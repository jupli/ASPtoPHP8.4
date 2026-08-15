import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
Randomize

Select Case 1
    Case 1
        FakeUnknownStatement123
End Select
`;

let warnings = [];
const res = compileVBScript(code, warnings);
console.log(res);
console.log("WARNINGS:", warnings);
