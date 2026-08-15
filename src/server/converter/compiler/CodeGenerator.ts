import { ProgramNode, StatementNode, SelectCaseStatement, CaseClause, UnknownStatement, RandomizeStatement, CommentStatement, AssignmentStatement, MethodInvocationStatement, ExpressionNode, IdentifierNode } from "./AST";
import { Token, TokenType } from "./Lexer";

export class CodeGenerator {
    private lines: string[] = [];
    public warnings: any[] = [];
    private indentLevel = 0;

    private emit(str: string) {
        this.lines.push("    ".repeat(this.indentLevel) + str);
    }

    private indent() { this.indentLevel++; }
    private dedent() { this.indentLevel--; }

    public generate(program: ProgramNode): string {
        for (const stmt of program.statements) {
            this.generateStatement(stmt);
        }
        return this.lines.join("\n");
    }

    private generateStatement(stmt: StatementNode) {
        switch (stmt.type) {
            case "InlineHtml":
                this.emit(`?>${stmt.html}<?php`);
                break;
            case "Comment":
                this.emit(`// ${stmt.text}`);
                break;
            case "Randomize":
                if (stmt.expression && stmt.expression.length > 0) {
                    const expr = this.tokensToPhpExpression(stmt.expression);
                    this.emit(`mt_srand(${expr}); // Warning: VBScript Randomize semantics may vary`);
                } else {
                    this.emit(`mt_srand();`);
                }
                break;
            case "SelectCase":
                this.generateSelectCase(stmt);
                break;
            case "Assignment":
                this.generateAssignment(stmt);
                break;
            case "MethodInvocationStatement":
                this.generateMethodInvocationStatement(stmt);
                break;
            case "Unknown":
                this.generateUnknown(stmt);
                break;
        }
    }

    private generateAssignment(stmt: AssignmentStatement) {
        // e.g. target = value
        const targetCode = this.generateExpression(stmt.target);
        const valueCode = this.generateExpression(stmt.value);
        
        // ASP Special cases
        if (targetCode.toLowerCase() === "$response->expires") {
            this.emit(`// MANUAL_REVIEW_REQUIRED: VBScript Response.Expires = ${valueCode}`);
            this.warnings.push({ line: stmt.line || 0, message: `Response.Expires requires explicit PHP header equivalent.`, construct: "ASP Object" });
            this.emit(`// http_response_code(...) or header(...) needed here instead of $response->expires`);
            this.emit(`$response->expires = ${valueCode};`); // fallback
            return;
        }

        this.emit(`${targetCode} = ${valueCode};`);
    }

    private generateMethodInvocationStatement(stmt: MethodInvocationStatement) {
        const inv = stmt.invocation;
        const objCode = this.generateExpression(inv.object);
        const argsCode = inv.arguments.map(a => this.generateExpression(a)).join(', ');
        
        // Handle Global namespace functions like "Response.Write" 
        // Wait, "Response.Write" parsed as MemberAccess with method = "Write".
        if (inv.object.type === "Identifier" && (inv.object as IdentifierNode).name.toLowerCase() === "response") {
            if (inv.method.toLowerCase() === "write") {
                this.emit(`echo ${argsCode};`);
                return;
            }
            if (inv.method.toLowerCase() === "redirect") {
                this.emit(`header("Location: " . ${argsCode});`);
                this.emit(`exit;`);
                return;
            }
        }
        
        if (objCode === "$Global") {
            // It's a Sub call without object
            this.emit(`${inv.method}(${argsCode});`);
            return;
        }

        this.emit(`${objCode}->${inv.method}(${argsCode});`);
    }

    private generateExpression(expr: ExpressionNode): string {
        switch (expr.type) {
            case "Identifier":
                const lower = expr.name.toLowerCase();
                if (lower === "rnd") return "(mt_rand() / mt_getrandmax())";
                if (lower === "int") return "intval";
                return this.sanitizeIdentifier(expr.name);
            case "MemberAccess":
                return `${this.generateExpression(expr.object)}->${expr.member}`;
            case "Literal":
                if (expr.literalType === "String") {
                    // Escape inner quotes and wrap in double quotes
                    return `"${expr.value.replace(/"/g, '\\"')}"`;
                }
                if (expr.literalType === "Boolean") {
                    return expr.value.toLowerCase();
                } else if (expr.literalType === "Null") {
                    return "null";
                }
                return expr.value; // number
            case "ObjectCreation":
                this.warnings.push({ line: expr.line || 0, message: `Server.CreateObject("${expr.progId}") requires manual mapping.`, construct: "COM Object" });
                return `/* MANUAL_REVIEW_REQUIRED: CreateObject("${expr.progId}") */ new COM("${expr.progId}")`;
            case "MethodInvocation":
                const objCode = this.generateExpression(expr.object);
                const argsCode = expr.arguments.map(a => this.generateExpression(a)).join(', ');
                return `${objCode}->${expr.method}(${argsCode})`;
            case "RawExpression":
                return this.tokensToPhpExpression(expr.tokens);
            default:
                return "null";
        }
    }

    private sanitizeIdentifier(name: string): string {
        const reserved = new Set(['list', 'array', 'echo', 'print', 'function', 'class', 'interface', 'trait']);
        const lower = name.toLowerCase();
        if (reserved.has(lower)) {
            return `$vbs_${name}`; // safe prefix
        }
        return `$${name}`;
    }

    private generateSelectCase(stmt: SelectCaseStatement) {
        const expr = this.tokensToPhpExpression(stmt.expression);
        this.emit(`switch (${expr}) {`);
        this.indent();
        
        for (const c of stmt.cases) {
            if (c.isElse) {
                this.emit(`default:`);
            } else {
                for (const cond of c.conditions) {
                    if (cond.type === "Value") {
                        const val = this.tokensToPhpExpression(cond.value!);
                        this.emit(`case ${val}:`);
                    } else if (cond.type === "Range") {
                        const start = this.tokensToPhpExpression(cond.start!);
                        const end = this.tokensToPhpExpression(cond.end!);
                        this.warnings.push({ message: "VBScript Case Range translated with warning. MANUAL_REVIEW_REQUIRED.", construct: "Select Case" });
                        this.emit(`// MANUAL_REVIEW_REQUIRED: Case ${start} To ${end}`);
                        this.emit(`case ${start}: // TO DO: To ${end}`);
                    } else if (cond.type === "Is") {
                        const val = this.tokensToPhpExpression(cond.value!);
                        this.warnings.push({ message: `VBScript Case Is translated with warning. MANUAL_REVIEW_REQUIRED.`, construct: "Select Case" });
                        this.emit(`// MANUAL_REVIEW_REQUIRED: Case Is ${cond.operator} ${val}`);
                        this.emit(`case ${val}: // Is ${cond.operator}`);
                    }
                }
            }
            this.indent();
            for (const s of c.statements) {
                this.generateStatement(s);
            }
            this.emit(`break;`);
            this.dedent();
        }
        
        this.dedent();
        this.emit(`}`);
    }

    private generateUnknown(stmt: UnknownStatement) {
        let line = stmt.rawLine;
        if (!line) return;

        // Output
        if (line.match(/^Response\.Write\s*(.*)/i)) {
            const expr = line.replace(/^Response\.Write\s*(.*)/i, '$1');
            this.emit(`echo ${this.translateExpression(expr)};`);
            return;
        }

        // Redirect
        if (line.match(/^Response\.Redirect\s*(.*)/i)) {
            const expr = line.replace(/^Response\.Redirect\s*(.*)/i, '$1');
            this.emit(`header("Location: " . ${this.translateExpression(expr)});`);
            this.emit(`exit;`);
            return;
        }

        // Variables & Const
        if (line.match(/^Dim\s+(.*)/i)) {
            const vars = line.replace(/^Dim\s+(.*)/i, '$1').split(',');
            vars.forEach(v => {
                const vName = v.trim();
                if (vName.includes('(')) {
                    const cleanName = vName.substring(0, vName.indexOf('('));
                    this.emit(`$${cleanName} = [];`);
                } else {
                    this.emit(`$${vName} = null;`);
                }
            });
            return;
        }

        // Variable assignment
        if (line.match(/^Set\s+(\w+)\s*=\s*(.*)/i)) {
            const match = line.match(/^Set\s+(\w+)\s*=\s*(.*)/i);
            this.emit(`$${match![1]} = ${this.translateExpression(match![2])};`);
            return;
        }

        // Server.CreateObject
        if (line.match(/Server\.CreateObject\s*\(\s*['"](.*)['"]\s*\)/i)) {
            this.warnings.push({ line: 0, message: "Server.CreateObject requires manual mapping.", construct: "COM Object" });
            const obj = line.replace(/.*Server\.CreateObject\s*\(\s*['"](.*)['"]\s*\).*/i, '$1');
            this.emit(`// MANUAL_REVIEW_REQUIRED: CreateObject ${obj}`);
            line = line.replace(/Server\.CreateObject\s*\(\s*['"](.*)['"]\s*\)/gi, `new COM("$1")`);
        }

        // ADODB Recordset/Connection
        if (line.toLowerCase().includes('adodb.')) {
            this.warnings.push({ line: 0, message: "ADODB usage detected. Consider PDO abstraction.", construct: "Database" });
        }

        // If Statements
        if (line.match(/^If\s+(.*)\s+Then/i)) {
            const condition = line.match(/^If\s+(.*)\s+Then/i)![1];
            this.emit(`if (${this.translateExpression(condition)}) {`);
            return;
        }
        if (line.match(/^ElseIf\s+(.*)\s+Then/i)) {
            const condition = line.match(/^ElseIf\s+(.*)\s+Then/i)![1];
            this.emit(`} elseif (${this.translateExpression(condition)}) {`);
            return;
        }
        if (line.match(/^Else/i)) {
            this.emit(`} else {`);
            return;
        }
        if (line.match(/^End\s+If/i)) {
            this.emit(`}`);
            return;
        }

        // For Loops
        if (line.match(/^For\s+(\w+)\s*=\s*(.*)\s+To\s+(.*)/i)) {
            const match = line.match(/^For\s+(\w+)\s*=\s*(.*)\s+To\s+(.*)/i);
            const v = match![1];
            const start = match![2];
            const end = match![3];
            this.emit(`for ($${v} = ${start}; $${v} <= ${end}; $${v}++) {`);
            return;
        }

        if (line.match(/^For\s+Each\s+(\w+)\s+In\s+(.*)/i)) {
            const match = line.match(/^For\s+Each\s+(\w+)\s+In\s+(.*)/i);
            const v = match![1];
            const arr = match![2];
            this.emit(`foreach ($${arr} as $${v}) {`);
            return;
        }

        if (line.match(/^Next(\s+\w+)?/i)) {
            this.emit(`}`);
            return;
        }

        // Function / Sub
        if (line.match(/^(Function|Sub)\s+(\w+)\s*\((.*)\)/i)) {
            const match = line.match(/^(Function|Sub)\s+(\w+)\s*\((.*)\)/i);
            const name = match![2];
            const rawArgs = (match![3] || "").trim();
            const args = rawArgs ? rawArgs.split(',').map(a => a.trim()).filter(Boolean).map(a => `$${a.replace(/^ByVal\s+|ByRef\s+/i, '').replace(/^[^\w$]+/, '')}`).join(', ') : '';
            this.emit(`function ${name}(${args}) {`);
            return;
        }

        if (line.match(/^(Function|Sub)\s+(\w+)/i)) {
            const match = line.match(/^(Function|Sub)\s+(\w+)/i);
            const name = match![2];
            this.emit(`function ${name}() {`);
            return;
        }

        if (line.match(/^End\s+(Function|Sub)/i)) {
            this.emit(`}`);
            return;
        }

        // On Error Resume Next
        if (line.match(/^On\s+Error\s+Resume\s+Next/i)) {
            this.warnings.push({ line: 0, message: "On Error Resume Next detected. Error suppression requires try/catch block mapping.", construct: "Error Handling" });
            this.emit(`// MANUAL_REVIEW_REQUIRED: On Error Resume Next`);
            return;
        }

        // Standard variable assignment: X = Y
        if (line.match(/^(\w+)\s*=\s*(.*)/)) {
            const match = line.match(/^(\w+)\s*=\s*(.*)/);
            if (match![1].toLowerCase() !== 'response' && match![1].toLowerCase() !== 'request' && match![1].toLowerCase() !== 'session' && match![1].toLowerCase() !== 'application') {
                this.emit(`$${match![1]} = ${this.translateExpression(match![2])};`);
                return;
            }
        }

        // Method calls like: obj.Method arg1, arg2
        if (line.match(/^(\w+\.\w+)\s+(.*)/) && !line.includes('=')) {
            const match = line.match(/^(\w+\.\w+)\s+(.*)/);
            const method = match![1].replace('.', '->');
            const args = match![2].split(',').map(a => this.translateExpression(a.trim())).join(', ');
            this.emit(`$${method.split('->')[0]}->${method.split('->')[1]}(${args});`);
            return;
        }

        // Call Subroutine
        if (line.match(/^Call\s+(\w+)\((.*)\)/i)) {
            const match = line.match(/^Call\s+(\w+)\((.*)\)/i);
            this.emit(`${match![1]}(${this.translateExpression(match![2])});`);
            return;
        }

        // Generic fallback for unhandled line
        this.warnings.push({ line: stmt.line || 0, message: `Could not translate statement: ${line}`, construct: "Unknown" });
        this.emit(`/* UNTRANSLATED: ${line} */`);
    }

    public tokensToPhpExpression(tokens: Token[]): string {
        let res = "";
        let expectMember = false;

        for (let i = 0; i < tokens.length; i++) {
            const t = tokens[i];
            
            if (t.type === TokenType.String) {
                res += `"${t.value.replace(/"/g, '\\"')}"`;
                expectMember = false;
            } else if (t.type === TokenType.Identifier) {
                const lower = t.value.toLowerCase();
                if (lower === "rnd") res += "(mt_rand() / mt_getrandmax())";
                else if (lower === "int") res += "intval";
                else {
                    if (expectMember) {
                        res += t.value;
                    } else {
                        res += this.sanitizeIdentifier(t.value);
                    }
                }
                expectMember = false;
            } else if (t.type === TokenType.Keyword) {
                const lower = t.value.toLowerCase();
                if (lower === "and") res += " && ";
                else if (lower === "or") res += " || ";
                else if (lower === "not") res += " ! ";
                else if (lower === "mod") res += " % ";
                else if (lower === "true" || lower === "false" || lower === "null") res += lower;
                else {
                    if (expectMember) {
                        res += t.value;
                    } else {
                        res += this.sanitizeIdentifier(t.value);
                    }
                }
                expectMember = false;
            } else if (t.type === TokenType.Symbol) {
                if (t.value === '<>') res += '!=';
                else if (t.value === '.') {
                    res += '->';
                    expectMember = true;
                    continue; // Skip the expectMember reset
                }
                else if (t.value === '&') {
                    // Check if the previous token was a number literal like &H10 (hex)?
                    // Wait, Lexer handles &H as TokenType.Number!
                    // So this & is strictly string concatenation.
                    res += ' . ';
                }
                else res += t.value;
                expectMember = false;
            } else {
                res += t.value;
                expectMember = false;
            }
        }
        return res.trim();
    }

    private translateExpression(expr: string): string {
        let e = expr.trim();
        e = e.replace(/\s+&\s+/g, ' . ');
        e = e.replace(/(?<!["'\.])\b([a-zA-Z_]\w*)\b(?!\s*\()/g, (match) => {
            const reserved = ['true', 'false', 'null', 'and', 'or', 'not', 'mod'];
            if (reserved.includes(match.toLowerCase())) {
                if (match.toLowerCase() === 'and') return '&&';
                if (match.toLowerCase() === 'or') return '||';
                if (match.toLowerCase() === 'not') return '!';
                if (match.toLowerCase() === 'mod') return '%';
                return match.toLowerCase();
            }
            if (match.toLowerCase() === 'rnd') return '(mt_rand() / mt_getrandmax())';
            if (match.toLowerCase() === 'int') return 'intval';
            return `$${match}`;
        });
        e = e.replace(/\bInt\s*\(/gi, 'intval(');
        e = e.replace(/\bRnd\b/gi, '(mt_rand() / mt_getrandmax())');
        e = e.replace(/<>/g, '!=');
        
        // Request objects
        e = e.replace(/\$Request\.QueryString\(['"](.*?)['"]\)/gi, '$_GET["$1"]');
        e = e.replace(/\$Request\.Form\(['"](.*?)['"]\)/gi, '$_POST["$1"]');
        e = e.replace(/\$Request\.Cookies\(['"](.*?)['"]\)/gi, '$_COOKIE["$1"]');
        e = e.replace(/\$Session\(['"](.*?)['"]\)/gi, '$_SESSION["$1"]');
        e = e.replace(/\$Application\(['"](.*?)['"]\)/gi, '/* $_APP */ $GLOBALS["$1"]');
        return e;
    }
}
