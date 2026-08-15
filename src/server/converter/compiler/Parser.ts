import { Token, TokenType } from "./Lexer";
import { ProgramNode, StatementNode, SelectCaseStatement, CaseClause, CaseCondition, RandomizeStatement, UnknownStatement, CommentStatement, ExpressionNode, IdentifierNode, MemberAccessNode, MethodInvocationNode, AssignmentStatement, MethodInvocationStatement } from "./AST";

export class Parser {
    private tokens: Token[];
    private pos: number = 0;

    constructor(tokens: Token[]) {
        this.tokens = tokens;
    }

    private peek(offset: number = 0): Token {
        if (this.pos + offset >= this.tokens.length) {
            return this.tokens[this.tokens.length - 1]; // EOF
        }
        return this.tokens[this.pos + offset];
    }

    private advance(): Token {
        if (this.pos < this.tokens.length) {
            return this.tokens[this.pos++];
        }
        return this.tokens[this.tokens.length - 1];
    }

    private matchKeyword(kw: string, offset: number = 0): boolean {
        const t = this.peek(offset);
        return t.type === TokenType.Keyword && t.value === kw;
    }

    private skipNewlines() {
        while (this.peek().type === TokenType.Newline) {
            this.advance();
        }
    }

    public parse(): ProgramNode {
        const statements: StatementNode[] = [];
        this.skipNewlines();
        let lastPos = -1;
        let stalledCount = 0;

        while (this.peek().type !== TokenType.EOF) {
            const currentPos = this.pos;
            if (currentPos === lastPos) {
                stalledCount++;
                if (stalledCount > 2) {
                    // Force advance 1 token to prevent infinite freeze
                    this.advance();
                    stalledCount = 0;
                    this.skipNewlines();
                    continue;
                }
            } else {
                lastPos = currentPos;
                stalledCount = 0;
            }

            statements.push(this.parseStatement());
            this.skipNewlines();
        }
        return { type: "Program", statements };
    }

    private parseStatement(): StatementNode {
        const t = this.peek();

        if (t.type === TokenType.InlineHtml) {
            this.advance();
            return { type: "InlineHtml", html: t.value, line: t.line, col: t.col };
        }

        if (t.type === TokenType.Comment) {
            this.advance();
            return { type: "Comment", text: t.value, line: t.line, col: t.col };
        }

        if (this.matchKeyword("randomize")) {
            this.advance(); // consume randomize
            let expression: Token[] | null = null;
            if (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF) {
                expression = this.parseExpressionTokens();
            }
            return { type: "Randomize", expression, line: t.line, col: t.col };
        }

        if (this.matchKeyword("select") && this.matchKeyword("case", 1)) {
            return this.parseSelectCase();
        }

        if (this.matchKeyword("set")) {
            const startToken = this.peek();
            this.advance(); // consume set
            const targetStmt = this.tryParseAssignmentOrCall(true);
            if (targetStmt) return targetStmt;
        }

        const assignmentOrCall = this.tryParseAssignmentOrCall(false);
        if (assignmentOrCall) {
            return assignmentOrCall;
        }

        // Fallback to UnknownStatement
        return this.parseUnknownStatement();
    }

    private tryParseAssignmentOrCall(isSet: boolean): StatementNode | null {
        const startPos = this.pos;
        
        let target: ExpressionNode | null = null;
        const firstToken = this.peek();
        
        if (firstToken.type === TokenType.Identifier || firstToken.type === TokenType.Keyword) {
            this.advance();
            target = { type: "Identifier", name: firstToken.value, line: firstToken.line, col: firstToken.col };
            
            while (this.peek().value === '.') {
                this.advance();
                const member = this.advance();
                if (member.type === TokenType.Identifier || member.type === TokenType.Keyword) {
                    target = { type: "MemberAccess", object: target, member: member.value, line: target.line, col: target.col };
                } else {
                    break;
                }
            }
        }
        
        if (!target) {
            this.pos = startPos;
            return null;
        }

        if (this.peek().value === '=') {
            this.advance();
            const value = this.parseExpressionArg(); 
            return { type: "Assignment", target, value, isSet, line: firstToken.line, col: firstToken.col };
        }
        
        if (!isSet && (target.type === "MemberAccess" || target.type === "Identifier")) {
            const args: ExpressionNode[] = [];
            
            // Method with parens? oXml.Open("GET")
            let hasParens = false;
            if (this.peek().value === '(') {
                // Peek ahead to see if it's a full argument list wrapped in parens, or just part of expression
                // Actually if it's a call with parens, the parens are part of the arguments.
                // In VBScript, `Call foo(1, 2)` or `foo 1, 2`. 
                // Let's just parse args normally, VBScript allows parens for a single arg without `Call`,
                // or for return values.
            }

            while (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF) {
                 args.push(this.parseExpressionArg()); 
                 if (this.peek().value === ',') {
                     this.advance();
                 }
            }
            
            let methodInvocation: MethodInvocationNode;
            if (target.type === "MemberAccess") {
                methodInvocation = {
                    type: "MethodInvocation",
                    object: (target as MemberAccessNode).object,
                    method: (target as MemberAccessNode).member,
                    arguments: args,
                    line: target.line,
                    col: target.col
                };
            } else {
                 methodInvocation = {
                    type: "MethodInvocation",
                    object: { type: "Identifier", name: "Global", line: target.line, col: target.col },
                    method: (target as IdentifierNode).name,
                    arguments: args,
                    line: target.line,
                    col: target.col
                 };
            }
            
            return { type: "MethodInvocationStatement", invocation: methodInvocation, line: firstToken.line, col: firstToken.col };
        }
        
        this.pos = startPos;
        return null;
    }

    private parseExpressionArg(): ExpressionNode {
        const startToken = this.peek();
        const tokens: Token[] = [];
        let openParens = 0;
        
        while (this.pos < this.tokens.length) {
            const t = this.peek();
            if (t.type === TokenType.Newline || t.type === TokenType.EOF) break;
            if (t.value === ',' && openParens === 0) break;
            
            if (t.value === '(') openParens++;
            if (t.value === ')') {
                if (openParens === 0) break;
                openParens--;
            }
            
            tokens.push(this.advance());
        }
        
        if (tokens.length >= 4 && 
            tokens[0].value.toLowerCase() === "server" && 
            tokens[1].value === "." && 
            tokens[2].value.toLowerCase() === "createobject" && 
            tokens[3].value === "(") {
            
            let progId = "";
            if (tokens[4] && tokens[4].type === TokenType.String) {
                progId = tokens[4].value.replace(/^"|"$/g, "");
            }
            return { type: "ObjectCreation", progId, line: startToken.line, col: startToken.col };
        }
        
        if (tokens.length === 1) {
            const t = tokens[0];
            if (t.type === TokenType.String) return { type: "Literal", literalType: "String", value: t.value, line: t.line, col: t.col };
            if (t.type === TokenType.Number) return { type: "Literal", literalType: "Number", value: t.value, line: t.line, col: t.col };
            if (t.type === TokenType.Keyword) {
                 const lower = t.value.toLowerCase();
                 if (lower === "true" || lower === "false") return { type: "Literal", literalType: "Boolean", value: lower, line: t.line, col: t.col };
                 if (lower === "null" || lower === "nothing" || lower === "empty") return { type: "Literal", literalType: "Null", value: lower, line: t.line, col: t.col };
            }
            if (t.type === TokenType.Identifier) {
                 return { type: "Identifier", name: t.value, line: t.line, col: t.col };
            }
        }
        
        return { type: "RawExpression", tokens, line: startToken.line, col: startToken.col };
    }

    private parseExpressionTokens(): Token[] {
        const exprTokens: Token[] = [];
        while (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF) {
            exprTokens.push(this.advance());
        }
        return exprTokens;
    }

    private parseUnknownStatement(): UnknownStatement {
        const startToken = this.peek();
        const tokens: Token[] = [];
        let rawLine = "";
        while (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF) {
            const t = this.advance();
            tokens.push(t);
            if (t.type === TokenType.String) {
                rawLine += `"${t.value}"`;
            } else {
                rawLine += t.value;
            }
            // Add spaces naively just to keep tokens separated if needed, but the old converter regex 
            // relies on the exact raw string. We should really preserve the original source string.
            // Since we didn't store whitespace in Lexer, we'll join with spaces.
            if (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF) {
                if (t.type !== TokenType.Symbol && this.peek().type !== TokenType.Symbol) {
                    rawLine += " ";
                } else if (t.value === ',' || t.value === '(' || this.peek().value === ')') {
                    // heuristics for spacing
                    if (this.peek().value !== ')') rawLine += " ";
                } else {
                    rawLine += " ";
                }
            }
        }
        return { type: "Unknown", rawLine: rawLine.trim(), tokens, line: startToken.line, col: startToken.col };
    }

    private parseSelectCase(): SelectCaseStatement {
        const startToken = this.peek();
        this.advance(); // select
        this.advance(); // case
        
        const expression = this.parseExpressionTokens();
        this.skipNewlines();

        const cases: CaseClause[] = [];

        while (this.peek().type !== TokenType.EOF && !(this.matchKeyword("end") && this.matchKeyword("select", 1))) {
            if (this.matchKeyword("case")) {
                const caseStartToken = this.peek();
                this.advance(); // consume case
                
                let isElse = false;
                const conditions: CaseCondition[] = [];
                
                if (this.matchKeyword("else")) {
                    this.advance();
                    isElse = true;
                    // consume rest of line if any
                    this.parseExpressionTokens();
                } else {
                    // parse conditions: 1, 2 To 5, Is > 10
                    while (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF) {
                        if (this.matchKeyword("is")) {
                            this.advance(); // is
                            const operator = this.advance().value;
                            const valueTokens: Token[] = [];
                            while (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF && this.peek().value !== ',') {
                                valueTokens.push(this.advance());
                            }
                            conditions.push({ type: "Is", operator, value: valueTokens });
                        } else {
                            const valueTokens: Token[] = [];
                            while (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF && this.peek().value !== ',' && !this.matchKeyword("to")) {
                                valueTokens.push(this.advance());
                            }
                            if (this.matchKeyword("to")) {
                                this.advance(); // to
                                const endTokens: Token[] = [];
                                while (this.peek().type !== TokenType.Newline && this.peek().type !== TokenType.EOF && this.peek().value !== ',') {
                                    endTokens.push(this.advance());
                                }
                                conditions.push({ type: "Range", start: valueTokens, end: endTokens });
                            } else {
                                conditions.push({ type: "Value", value: valueTokens });
                            }
                        }
                        if (this.peek().value === ',') {
                            this.advance(); // consume comma
                        }
                    }
                }
                
                this.skipNewlines();
                
                const statements: StatementNode[] = [];
                while (this.peek().type !== TokenType.EOF && !this.matchKeyword("case") && !(this.matchKeyword("end") && this.matchKeyword("select", 1))) {
                    statements.push(this.parseStatement());
                    this.skipNewlines();
                }
                
                cases.push({ type: "Case", isElse, conditions, statements, line: caseStartToken.line, col: caseStartToken.col });
            } else {
                // If there's garbage between Select Case and first Case, just skip or parse as unknown
                const unknown = this.parseStatement();
                // Usually VBScript just ignores or errors, we'll just ignore for now or add to a dummy case
                this.skipNewlines();
            }
        }

        if (this.matchKeyword("end") && this.matchKeyword("select", 1)) {
            this.advance(); // end
            this.advance(); // select
        }

        return { type: "SelectCase", expression, cases, line: startToken.line, col: startToken.col };
    }
}
