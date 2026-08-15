import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
Select Case RandomNumber
    Case "1202"
        Response.Write "1202"
    Case "1203"
        Response.Write "1203"
End Select
`;

let warnings = [];
compileVBScript(code, warnings);
console.log(warnings);
