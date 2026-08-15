import { Lexer } from "./Lexer";
import { Parser } from "./Parser";

const code = `
Randomize
x = Int((2 * Rnd) + 1)

Select Case x
    Case "1"
        Response.Write "One"
    Case "2"
        Response.Write "Two"
End Select
`;

const lexer = new Lexer(code);
const tokens = lexer.tokenize();
console.log("Tokens:", tokens.map(t => t.value));
const parser = new Parser(tokens);
const ast = parser.parse();
console.log(JSON.stringify(ast, null, 2));
