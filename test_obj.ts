import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
Set oXml = Server.CreateObject("Microsoft.XMLHTTP")

oXml.Open "GET", url, False
oXml.Send

xmlDOM.async = false
xmlDOM.validateOnParse = false
xmlDOM.resolveExternals = false

Response.Expires = -1
`;

let warnings: any[] = [];
const res = compileVBScript(code, warnings);
console.log(res);
console.log("WARNINGS:", warnings);
