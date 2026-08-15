import assert from "assert";
import { compileVBScript } from "../converter/compiler/vbsCompiler";

function runTests() {
  console.log("Running Compiler Tests...");

  // Test 1: Randomize & Rnd
  const code1 = `
Randomize
x = Rnd
`;
  const php1 = compileVBScript(code1, []);
  assert(php1.includes("mt_srand();"), "Should have mt_srand()");
  assert(php1.includes("$x = (mt_rand() / mt_getrandmax());"), "Should have Rnd mapping");

  // Test 2: Randomize & Select Case
  const code2 = `
Randomize
x = Int((2 * Rnd) + 1)

Select Case x
    Case "1"
        Response.Write "One"

    Case "2"
        Response.Write "Two"
End Select
`;
  const php2 = compileVBScript(code2, []);
  assert(php2.includes("switch ($x)"), "Should have switch ($x)");
  assert(php2.includes('case "1":'), "Should have case 1");
  assert(php2.includes("echo \"One\";"), "Should have Response.Write One mapped correctly");
  assert(php2.replace(/\s+/g, '').includes("$x=intval((2*(mt_rand()/mt_getrandmax()))+1);"), "Should map Int and Rnd correctly inside expression");

  // Test 3: Case Else
  const code3 = `
Select Case x
    Case 1
        Response.Write "A"
    Case 2
        Response.Write "B"
    Case Else
        Response.Write "Other"
End Select
`;
  const php3 = compileVBScript(code3, []);
  assert(php3.includes("default:"), "Should have default branch");
  assert(php3.includes("echo \"Other\";"), "Should output Other");

  // Test 4: Multiple values
  const code4 = `
Select Case x
    Case 1, 2, 3
        Response.Write "Small"
End Select
`;
  const php4 = compileVBScript(code4, []);
  assert(php4.includes("case 1:"), "Should have case 1");
  assert(php4.includes("case 2:"), "Should have case 2");
  assert(php4.includes("case 3:"), "Should have case 3");
  assert(php4.includes("echo \"Small\";"), "Should output Small");

  // Test 5: Nested Select Case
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
  const php5 = compileVBScript(code5, []);
  assert(php5.includes("switch ($a)"), "Should have outer switch");
  assert(php5.includes("switch ($b)"), "Should have inner switch");
  assert(php5.includes('echo "a1 b1";'), "Should have inner body");

  // Test 6: Expressions
  const code6 = `
Select Case value
    Case 1 To 5
        Response.Write "Range"
    Case Is > 10
        Response.Write "Greater"
End Select
`;
  let warnings6: any[] = [];
  const php6 = compileVBScript(code6, warnings6);
  assert(php6.includes("case 1: // TO DO: To 5"), "Should map range with warning");
  assert(php6.includes("case 10: // Is >"), "Should map Is with warning");
  assert(warnings6.length > 0, "Should generate warnings for complex cases");

  console.log("All compiler tests passed!");
}

runTests();
