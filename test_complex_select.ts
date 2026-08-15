import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
Select Case x

    Case 1

        If y = 1 Then
            Response.Write "A"
        Else
            Response.Write "B"
        End If

    Case 2

        For Each item In items
            Response.Write item
        Next

End Select
`;

let warnings = [];
const res = compileVBScript(code, warnings);
console.log(res);
console.log("WARNINGS:", warnings);
