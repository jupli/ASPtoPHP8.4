import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
Randomize

RandomNumber = Int((2 * Rnd) + 1)

Select Case RandomNumber
    Case "1"
        Response.Write "One"

    Case "2"
        Response.Write "Two"
End Select
`;

let warnings = [];
const res = compileVBScript(code, warnings);
console.log(res);
console.log("WARNINGS:", warnings);
