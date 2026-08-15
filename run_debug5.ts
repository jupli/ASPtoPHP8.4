import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";
const code5 = `
Select Case a
    Case 1
        Select Case b
            Case 1
                Response.Write "a1 b1"
            Case 2
                Response.Write "a1 b2"
        End Select
    Case 2
        Response.Write "a2"
End Select
`;
console.log(compileVBScript(code5, []));
