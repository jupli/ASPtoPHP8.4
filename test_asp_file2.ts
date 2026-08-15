import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
<html>
<body>
<% Select Case RandomNumber %>
    <% Case "1202" %>
        <% Response.Write "1202" %>
    <% Case "1203" %>
        <% Response.Write "1203" %>
    <% Case "1204" %>
        <% FakeUnknownStatement123 %>
<% End Select %>
</body>
</html>
`;

let warnings = [];
const res = compileVBScript(code, warnings, true);
console.log(res);
console.log("WARNINGS:", warnings);
