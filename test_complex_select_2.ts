import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
Select Case a

    Case 1

        Select Case b

            Case 1
                Response.Write "A1"

            Case 2
                Response.Write "A2"

        End Select

    Case 2

        Response.Write "B"

End Select
`;

let warnings = [];
const res = compileVBScript(code, warnings);
console.log(res);
console.log("WARNINGS:", warnings);
