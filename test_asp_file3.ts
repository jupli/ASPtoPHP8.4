import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
<%@ Language=VBScript %>
<html>
<% Response.Write "Hello" %>
</html>
`;

let warnings = [];
const res = compileVBScript(code, warnings, true);
console.log(res);
