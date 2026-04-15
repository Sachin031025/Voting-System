const fs = require('fs');
const html = fs.readFileSync('frontend/vote.html', 'utf8');
const scriptMatch = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (scriptMatch) {
  const code = scriptMatch[1];
  try {
    // Attempt to parse the code
    const acorn = require('acorn');
    acorn.parse(code, { ecmaVersion: 2022, sourceType: 'module' });
    console.log("Syntax is OK!");
  } catch (e) {
    console.error("Syntax Error found!");
    console.error(e);
  }
} else {
  console.log("No script found");
}
