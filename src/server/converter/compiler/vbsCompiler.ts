import { Lexer } from "./Lexer";
import { Parser } from "./Parser";
import { CodeGenerator } from "./CodeGenerator";

export function compileVBScript(code: string, globalWarnings: any[], isAsp: boolean = false): string {
    try {
        const lexer = new Lexer(code, isAsp);
        const tokens = lexer.tokenize();
        
        const parser = new Parser(tokens);
        const ast = parser.parse();
        
        const generator = new CodeGenerator();
        let phpCode = generator.generate(ast);
        
        // If it's ASP, CodeGenerator emits ?>HTML<?php for HTML blocks.
        // So we need to wrap the whole generated script in <?php ... ?>
        if (isAsp) {
            phpCode = `<?php\n${phpCode}\n?>`;
            // Clean up empty tags that might be generated at the ends or between HTML blocks
            phpCode = phpCode.replace(/<\?php\s*\?>\n?/g, "");
        }
        
        // Merge warnings
        if (generator.warnings.length > 0) {
            globalWarnings.push(...generator.warnings);
        }
        
        return phpCode;
    } catch (err: any) {
        globalWarnings.push({
            construct: "COMPILER_FALLBACK",
            message: `AST compiler fallback: ${err?.message || "Syntax variation"}`,
            line: 1
        });
        // Return raw code safely wrapped in PHP/HTML tags
        if (isAsp) {
            return code;
        }
        return `<?php\n// MANUAL_REVIEW_REQUIRED: AST Compiler fallback\n${code}\n?>`;
    }
}
