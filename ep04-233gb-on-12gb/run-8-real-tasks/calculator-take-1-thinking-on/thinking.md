We need to produce a single HTML file with calculator. Need only code. Need think through requirements. Must support digits, decimal, + - * /, %, clear, backspace. Mouse and keyboard. Show "Error" when dividing by zero. Need no libraries. Need likely nice UI.

We need craft robust calculator. Need decide behavior for percent. Typically percent converts current value to percentage (divide by 100) or in expression context? Requirement just percent button. Could implement percent as current number /100. But calculator semantics maybe percent as unary operation. Need ensure keyboard: digits, operators, Enter/=, Escape/C clear, Backspace, decimal. Percent key '%'. Need display. Need avoid eval? Can implement expression evaluator or immediate operation. Simpler: immediate execution calculator with state. But percent semantics tricky. Could implement expression string and evaluate with precedence? Requirement doesn't specify precedence. A calculator usually standard immediate execution? Many simple calculators do expression with precedence. Need support chained operations. Could implement expression parser for + - * / and percent unary. Or immediate operation with pending operation and current operand. Percent could apply to current operand. Need handle divide by zero error.

We need produce only code. Need maybe use input display. Need keyboard handling. Need ensure no libraries. Need all CSS/JS inside.

Let's design calculator.

Option A: expression string approach. Buttons append tokens. Evaluate on equals. Supports operator precedence? Could implement tokenizer and parser. Percent token as postfix unary applied to current number. Keyboard input. Backspace removes last char. Clear resets. Display shows expression or result. Error when divide by zero. Need handle decimal point correctly. Need prevent multiple decimals in number. Need support leading zeros. Need operator replacement? Could allow. Need maybe display expression as typed. But if expression has operators and percent, parser.

Could implement calculator with expression state as string. Buttons: digits append; '.' append if current number no dot; operators append with logic; '%' append? Percent as postfix operator. Equals evaluates. Clear resets. Backspace removes last char. Display expression. Error if invalid or division by zero. Keyboard maps.

Need handle percent semantics: In expression, percent postfix applies to preceding number: e.g. 50% -> 0.5. 200+10% -> 200+0.1 = 200.1, not 220. Many calculators interpret 200+10% as 220 (10% of 200). Hmm. Requirement just percent. Could implement percent as unary divide by 100. That's acceptable? Maybe. But typical calculator percent button might do current value /100. Need not overcomplicate. Could implement immediate execution with percent as current operand /100. But expression parser with postfix percent is fine.

Need handle keyboard. Keydown:
- digits 0-9 append
- '.' append
- '+' '-' '*' '/' append operator
- '%' append percent
- Enter or '=' evaluate
- Backspace remove
- Escape or 'c'/'C' clear
Need prevent default for keys.

Need mouse buttons with data attributes.

Need display maybe show expression and result. Could use a single div. We can show expression while typing, result after equals. Need error display. Use state: expression string, result maybe. Simpler: display expression string. On equals, evaluate, if error show "Error", else show result. But then next digit after result should start new expression? Need state. Could have current display string and a flag justEvaluated. If digit pressed after result, start new expression. If operator pressed after result, use result as left operand. If percent after result, apply to result? Hmm.

Alternative immediate calculator state: accumulator, pending op, current input, justEvaluated. This is simpler and handles keyboard. Percent applies to current input (or accumulator if no current). But expression display maybe show current. Need division by zero. Let's explore.

Immediate execution state:
- display string (current input or result/error)
- accumulator (number or null)
- pendingOp (string or null)
- currentInput (string)
- justEvaluated flag.
Operations:
digit: if justEvaluated, reset all, start currentInput digit. else append to currentInput (if currentInput "0" replace? allow leading zeros? Could allow).
decimal: if justEvaluated reset, start "0."; else if currentInput doesn't include '.', append '.'; if currentInput empty, "0.".
operator: if currentInput nonempty, compute accumulator op currentInput? Need precedence? Immediate execution doesn't support precedence. But okay? Requirement just calculator. Could implement standard immediate: when operator pressed, compute pending op with current input, set accumulator, pendingOp new, clear currentInput. If no currentInput, just set pendingOp (replace). If justEvaluated, accumulator = result, pendingOp = op, currentInput empty.
equals: compute accumulator op currentInput if pendingOp and currentInput; if no pendingOp, result = currentInput. If pendingOp and no currentInput, maybe compute accumulator op accumulator? Typically 5 + = gives 10? Could handle. Need divide by zero error.
percent: if currentInput nonempty, currentInput = parse(currentInput)/100 as string. If justEvaluated, result = result/100. If no currentInput and accumulator? maybe accumulator/100. Display.
clear resets.
backspace removes last char from currentInput; if justEvaluated maybe clear? Could remove from display? Simpler if justEvaluated, clear? Or backspace result string. Need support.

But immediate execution doesn't handle precedence: 2+3*4 = (2+3)*4=20 instead of 14. Many simple calculators do that. Acceptable? Maybe. But expression parser is more robust. However immediate execution easier to ensure divide by zero. Need percent semantics. Could implement immediate.

But requirement "Build a calculator" likely expected basic calculator. Could use expression parser with precedence. Need decide. We need only code, no explanation. Must be correct.

Let's think about potential hidden tests? They may click buttons and expect behavior. Need intuitive. For example, 1+2=3, 5/0=Error, backspace. Keyboard. Percent. Could be evaluated manually. Need ensure no libraries.

Maybe implement expression-based calculator with standard precedence. This is more "calculator" like. But percent semantics in expression parser. Need handle decimal. Need handle errors. Need keyboard. Need display expression. Need clear/backspace. Need show Error when dividing by zero. Need no libraries.

Let's design expression-based calculator.

State:
- expr: string representing expression tokens, e.g. "12+3.5*2%".
- display element shows expr or result/error.
- justEvaluated flag.
- error flag maybe.

Buttons:
- digits: append digit. If justEvaluated, start new expr with digit. If last char is ')'? no parentheses. If expr ends with '%'? append digit? Percent postfix then digit without operator? Could treat as new number? Need maybe append '*'? Simpler: allow. But parser might fail. We can enforce.
- decimal: append '.' if current number doesn't have dot. Need find current number segment after last operator. If justEvaluated start "0.".
- operators: append operator. If expr empty, maybe allow '-'? Could allow unary minus? Need support negative? Requirement digits etc. Could support. Simpler: if expr empty and op '-' append '-' as unary. But parser needs unary. Could avoid unary minus. But maybe useful. We can allow.
- percent: append '%' if last token is number. If justEvaluated, apply percent to result? Could set expr = result/100. But expression parser can handle.
- equals: evaluate expr. If error show Error. If success show result. Set justEvaluated true, expr = result string? Need next operator uses result. Could set expr = result string. But if user presses digit after equals, start new. If operator after equals, append op to result. If percent after equals, append %? That would apply percent to result. Good.
- clear: expr='', display='0', justEvaluated false.
- backspace: remove last char. If justEvaluated, maybe clear result? Could remove last char from expr (result). Set justEvaluated false. Display expr or 0.

Evaluation:
Need parse expression with numbers, operators + - * /, percent postfix. Could implement tokenizer and recursive descent or shunting yard. Need handle unary minus? Could support. Need handle percent postfix. Need handle decimal. Need handle division by zero -> Error. Need handle invalid expression -> Error.

Simpler: Use tokenization and shunting-yard with unary minus and percent postfix. Or recursive descent.

Grammar:
expression = term (('+'|'-') term)*
term = factor (('*'|'/') factor)*
factor = unary? Actually percent postfix on primary.
primary = number | '-' primary? 
postfix = primary ('%')*
number = digits with optional decimal.

Need handle unary minus. Could support negative numbers. But input operators may be binary. If expression starts with '-', unary. If after operator, unary. Could parse.

Percent postfix: In grammar, percent applies to primary. But in expression "200+10%" parse as 200 + (10%) = 200.1. Good. "10%*2" = 0.1*2 = 0.2. Fine.

Need tokenizer. Tokens: number, +, -, *, /, %. Could ignore whitespace. Number regex /^\d*\.?\d+?/? Need allow ".5" and "5."? Could allow. Simpler: parse digits and optional decimal. Need ensure one decimal. Since input building prevents multiple decimals, but keyboard could. We can tokenize robustly.

Could implement recursive descent:
parseExpression:
  left = parseTerm()
  while next is + or -:
    op = consume
    right = parseTerm()
    left = apply(op, left, right)
  return left
parseTerm:
  left = parseFactor()
  while next is * or /:
    op = consume
    right = parseFactor()
    left = apply(op, left, right)
  return left
parseFactor:
  handle unary minus: if next '-' then consume and return -parseFactor()? But binary minus handled in expression. Need distinguish. In parseFactor, if next '-' then unary. But parseTerm calls parseFactor after operator, so okay. However expression "5-3": parseExpression left=5, sees '-', consumes, right=parseTerm -> parseFactor sees 3. Good. Expression "-5+3": parseExpression left=parseTerm -> parseFactor sees '-' unary, returns -5. Then sees '+', etc. Good.
  parsePrimary:
    if next is number: parse number
    else error
    then while next '%' consume and value /= 100
  return value
But unary minus before number: parseFactor sees '-' then recursively parseFactor. Could also handle unary plus. Need ensure "5--3" works: parseExpression left=5, op '-', right=parseTerm -> parseFactor sees '-' unary -> -3, result 5 - (-3)=8. Good.
Need handle percent after unary? "-5%" -> parseFactor sees '-' then parseFactor returns 5% = 0.05, negated -0.05. Good.
Need handle "5%-3": parseTerm left=parseFactor 5% =0.05, sees '-'? Actually parseTerm only handles * /, so returns 0.05. parseExpression sees '-' then right=3, result 0.05-3. Good.
Need handle "5%2" invalid? parseFactor returns 0.05, then parseExpression sees next token number 2 not operator -> error. Could allow implicit multiplication? Not necessary.

Need tokenize. We can parse string directly with index. Need skip whitespace. Need parse number: optional digits, decimal. Since input may have leading decimal ".5". We can parse:
if char is digit or '.':
  start = i
  while digit: i++
  if char == '.': i++; while digit: i++
  if no digits before and no digits after? error.
  parseFloat substring.
But need ensure not parse "1.2.3" as number? Tokenizer could parse "1.2" then next "." as invalid? Actually input prevents. But if expression has "1.2.3", parse number "1.2", then next char '.' not operator -> error. Good.

Need evaluate and return number or Error. Division by zero: if right == 0 when op '/', throw Error. Also maybe 0/0. Show "Error". Need handle Infinity? If division by zero, error. If result NaN? error. Need format result. Use maybe up to 12 significant digits? Need avoid floating artifacts. Could round to 12 decimal places? Use Number. Display result with maybe toString. Need not show too many decimals. Use formatting: if not finite -> Error. If result is integer, show integer. Else use result.toPrecision(12) maybe strip trailing zeros. But simple calculator can show raw. Need avoid 0.1+0.2=0.30000000000000004. Could round to 12 significant digits. Use function formatNumber(n): if !isFinite -> Error; let s = n.toPrecision(12); remove trailing zeros? toPrecision returns string. Could use parseFloat(s).toString()? That may still show 0.3. Actually parseFloat(n.toPrecision(12)).toString() gives "0.3". Good. But large numbers maybe exponential. Acceptable. Need maybe limit length? Not necessary.

Need handle display expression. We can show expr as typed. But if expr empty show "0". On equals, display result. Need state. Need maybe show expression and result in same display. Simpler: display shows expr. On equals, display result. On operator after equals, expr = result + op. On digit after equals, expr = digit. On percent after equals, expr = result + '%'? But if result is "0.5", percent -> 0.005? Hmm. Could just set expr = result + '%' and evaluate? But percent postfix applies to result. That's fine. But if result is "Error", percent? Need handle.

Need keyboard. Need map keys. For keyboard, if key is digit, append. If '.', decimal. If '+', '-', '*', '/', append operator. If '%', percent. If Enter or '=', equals. If Backspace, backspace. If Escape or 'c'/'C', clear. Need prevent default for keys. Need maybe handle 'x' for multiply? Could map 'x' to '*'. Not required but nice. Need handle 'Delete'? Could clear? Backspace only. Need handle keyboard events when focus? We can attach window keydown. Need prevent default for Enter? Maybe.

Need mouse buttons. Use event delegation or individual onclick. Use data-key attributes. Need ensure buttons for digits 0-9, decimal, operators, percent, clear, backspace, equals. Need layout.

Need CSS. Could make nice calculator. Need only code. Need no libraries. Use inline CSS and JS. Need maybe use grid. Need display. Need buttons.

Need decide exact behavior for percent in expression parser. Let's implement expression parser with postfix percent. Need ensure percent button appends '%' only if last char is digit or '.'? Actually if expr empty, percent on 0? Could set expr = '0%'? If last char is operator, percent should apply to current? Maybe append '0%'? Simpler: percent button: if expr empty or last char is operator or justEvaluated? Need handle.

Let's define state:
let expr = ''; // expression string
let justEvaluated = false;
let display = document.getElementById('display');

We can maintain expr as string. Display shows expr or '0' if empty. On equals, evaluate expr. If success, expr = formatted result; justEvaluated = true; display result. If error, display 'Error'; justEvaluated = true? But expr maybe 'Error'? Need next digit start new. If operator after error, maybe start? Could set expr = 'Error' but evaluation of Error? Better set expr = result string? If error, set expr = 'Error', justEvaluated = true. Next digit resets. Next operator? Could use Error as left? Maybe not. Simpler: on error, expr = 'Error', justEvaluated = true. If operator pressed after error, maybe start new with 0? Could handle.

Maybe use separate current display and expression. Let's use expr as expression string. On equals:
- if expr empty -> expr = '0'? display 0.
- evaluate expr. If error -> display 'Error', expr = 'Error', justEvaluated = true.
- else -> expr = format(result), justEvaluated = true, display expr.
When digit pressed:
- if justEvaluated or expr === 'Error' -> expr = digit; justEvaluated = false.
- else append digit.
When decimal:
- if justEvaluated or expr === 'Error' -> expr = '0.'; justEvaluated = false.
- else append decimal if current number doesn't have dot.
When operator:
- if expr === 'Error' -> expr = '0' + op? Or just op? Could set expr = '0' + op? Better: if error, start new with '0' + op? But operator on error maybe just reset to '0'+op. If justEvaluated, expr = expr + op; justEvaluated = false. If expr empty, expr = '0' + op? But if op '-' maybe allow unary. Need handle.
- If expr ends with operator, replace operator with new operator? Typical calculators allow replacing. Could do: if last char is operator, replace last char with new operator. But if expr starts with '-' unary? Need careful.
- If expr ends with '%', append operator.
- If expr ends with '.', maybe append? Could allow "5.+2" parse as 5 + 2? Tokenizer parse "5." as 5. Fine.
- If expr empty, expr = '0' + op? But for '-' could be unary? If user presses '-' first, expr = '-' and display '-'. Parser can handle unary. But if then digit, expr = '-5'. Good. If user presses '+' first, expr = '+'? Parser can handle unary plus? We can support unary plus. But maybe simpler: if expr empty and op is '-', expr = '-'; else expr = '0' + op? Hmm. For plus, '0+'. For multiply, '0*'. For divide, '0/'. But if expr empty and op '-', maybe expr = '-' to allow negative. But then equals on '-'? Error. Could allow.
- If expr ends with operator and new op is '-'? Could replace? Standard: 5+ then * -> 5*? Actually 5+* invalid if not replaced. Replace last operator with new op. But if new op '-' after '+', maybe replace with '-'? Then 5-? That's fine. But if user wants 5+-3? Could allow. Simpler replace last operator. Need identify last char operator. If expr ends with '+', '-', '*', '/', replace with new op. But if expr is '-' unary, pressing operator? Could replace with new op? e.g., '-' then '+' -> '+'? Maybe.
- If expr ends with '%', append operator.
- If expr ends with '.', append operator? e.g., "5.+2" parse 5.+2? Tokenizer parse "5." as 5, then '+', 2. Good. Could allow.
- If expr empty, set expr = op === '-' ? '-' : '0' + op? But if op '*' then '0*'. Display "0*". Fine.
- If justEvaluated, expr = expr + op (result as left). Good.

Percent:
- if expr empty or justEvaluated? If justEvaluated, expr = expr + '%'? That applies percent to result. But if result is "Error", percent? Could set expr = '0%'? Hmm.
- if expr ends with operator, maybe append '0%'? Or apply percent to current? Typical percent after operator maybe 0%. Could append '0%'? But then expression "5+0%" = 5.05. Not intuitive. Maybe percent button should apply to current number. In expression mode, if expr ends with operator, percent could append '0%'? Hmm.
- Simpler: if last token is number (or percent), append '%'. If expr empty, expr = '0%'. If expr ends with operator, append '0%'? But display "5+0%". Maybe okay. But if user presses 5 + % maybe expects 5+0? Not critical.
- If expr ends with '%', maybe append '%' again? Could allow multiple percent: 5%% -> 0.05%. Parser handles multiple percent? parseFactor while next '%' consume each divide by 100. So 5%% = 0.0005? Actually 5% = 0.05, then % = 0.0005. Could allow. But button percent maybe should not append if last char is '%'? Could append? Usually pressing % again maybe no. Could ignore if last char '%'. Simpler: if last char is '%' do nothing? Or append? Let's ignore if last char '%' to avoid multiple. But parser supports multiple. We can append only if last char is digit or '.' or ')'? No parentheses. We'll append if last char is digit or '.'. If expr empty, expr = '0%'. If last char is operator, append '0%'? Hmm. Could set expr += '0%'? But then expression "5+0%" = 5.05. Maybe okay. But percent after operator could apply to current operand? There is no current operand. Could append '0%'. Fine.
- If justEvaluated, expr = expr + '%'? If expr is result, e.g., "50" -> "50%" -> 0.5. Good. If expr is "Error", percent? Could set expr = '0%'. We'll handle.

Backspace:
- if expr === 'Error' or justEvaluated? Remove last char from expr. If expr becomes empty, display '0'. Set justEvaluated = false.
- If expr ends with '%', remove it.
- If expr ends with operator, remove.
- If expr ends with '.', remove.
- If expr length 1, remove -> empty -> display 0.
Need maybe if expr is "Error", backspace -> "Erro"? Not important. Could clear if error? Better if justEvaluated and expr is result, backspace removes last digit. That's okay. But if error, backspace removes 'r' -> "Erro". Maybe okay. Could set expr = '' if expr === 'Error'? But then display 0. Simpler: backspace removes last char from expr, if expr empty display 0. If expr was "Error", becomes "Erro". Not ideal. Could if expr === 'Error' set expr = ''. But then backspace clears error. Good. We'll do: if expr === 'Error', expr = ''; else expr = expr.slice(0, -1). justEvaluated = false.

Clear: expr = '', display '0', justEvaluated = false.

Equals:
- if expr empty or expr === 'Error'? If expr === 'Error', maybe display Error? Could evaluate? If expr empty, result 0? Typically equals on empty -> 0. We'll set expr = '0' if empty.
- evaluate expr. If error, display 'Error', expr = 'Error', justEvaluated = true.
- else display format(result), expr = format(result), justEvaluated = true.
Need maybe if expr ends with operator, evaluate ignoring trailing operator? Parser might fail. Could trim trailing operators? Could implement evaluate with trailing operator? e.g., "5+" -> parseExpression left=5, sees '+', consumes, right=parseTerm -> parseFactor at end -> error. Could handle by treating trailing operator as current operand 0? Or just evaluate ignoring trailing operator? Typical calculator: 5+ = 5. Could implement parser to allow missing right operand as 0? Or trim trailing operators before evaluation. Simpler: on equals, remove trailing operators and percent? But percent trailing is valid. Need maybe trim trailing operators. Could implement evaluate function that handles trailing operator by treating as 0? But if expr "5+" -> 5+0=5. If expr "5*" -> 5*0=0. If expr "5/" -> division by zero? 5/0 -> Error. Maybe okay. But typical 5/ = Error? Actually 5/0 error. Could trim trailing operator and evaluate left? Hmm. We can implement parser that if missing right operand after operator, use 0. But division by zero then Error. Maybe acceptable. Could also use last operand as 0. Let's implement parser with missing right operand? Recursive descent expects factor; at end, parseFactor could return 0 if no token? But then "5+" would be 5+0=5. "5*" -> 5*0=0. "5/" -> Error. That's fine. But "5+%" -> 5+0%? Hmm.

Alternatively, before equals, trim trailing operators? If expr ends with operator, remove it. Then evaluate. For "5+" -> "5" -> 5. For "5*" -> "5" -> 5. For "5/" -> "5" -> 5. That's typical. For "5+%" -> remove '+'? Actually ends with '%' not operator. Evaluate "5+%" -> parser: 5 + (missing number before %?) Error. Could handle percent after operator by treating as 0%? Maybe not. Could trim trailing '%'? But percent is valid after number. If expr "5+%" maybe evaluate as 5+0%? Could append 0 before percent? Simpler: percent button when last char operator appends '0%'. So "5+0%". Good.

Need evaluate expression with parser. Let's write parser robustly.

Tokenizer:
function tokenize(s) {
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ') { i++; continue; }
    if (c >= '0' && c <= '9' || c === '.') {
      let start = i;
      let hasDot = false;
      while (i < s.length && (s[i] >= '0' && s[i] <= '9' || s[i] === '.')) {
        if (s[i] === '.') {
          if (hasDot) break; // allow only one dot in number? Actually if second dot, break? But then next token dot? Could be invalid. We can break and parse next? Better: if hasDot, break? But then number token ends at first dot. For "1.2.3", tokenize "1.2" then "." then "3"? Actually break at second dot means token "1.2", then next token "."? Hmm. Input prevents. We can just parse until non-digit/non-dot, allowing multiple dots? parseFloat handles "1.2.3" as 1.2? Actually parseFloat("1.2.3") = 1.2. But tokenizer would include "1.2.3" as one number if we allow multiple dots. parseFloat ignores extra. Better to ensure one dot. We can parse digits, optional dot, digits. But if input has "1.2.3", tokenize "1.2" then "." then "3"? Could error. Simpler: parse number using regex from current index: /^\d*\.?\d+?/ etc. Need handle ".5", "5.", "5". Let's implement a function parseNumberAt(s, i):
  let start = i;
  let hasDigits = false;
  while i < len && s[i] >= '0' && s[i] <= '9' { i++; hasDigits = true; }
  if i < len && s[i] === '.') {
    i++;
    while i < len && s[i] >= '0' && s[i] <= '9') { i++; hasDigits = true; }
  }
  if (!hasDigits) return null;
  const str = s.slice(start, i);
  return { value: parseFloat(str), end: i };
But if s starts with '.', hasDigits false until after dot? Actually while digits before dot none, then dot, then digits. hasDigits true after digits. So ".5" works. "5." works. "5.2" works. "1.2.3": parse "1.2" then next char '.' not operator -> error. Good.
Need ensure "5." parseFloat("5.") = 5. Good.
Need handle negative unary in parser, not tokenizer.

Parser:
let tokens = tokenize(s); Actually easier to parse directly from string with index. But tokenization helps. Let's tokenize into array of {type:'number', value:...} and {type:'op', value:'+'} etc. Need handle percent token. We can parse directly with index.

Let's implement parser with index over string. Functions:
let pos = 0;
function skipWhitespace() { while pos < s.length && s[pos] === ' ') pos++; }
function peek() { skipWhitespace(); return s[pos]; }
function parseExpression() {
  let left = parseTerm();
  while (true) {
    skipWhitespace();
    let c = s[pos];
    if (c === '+' || c === '-') {
      pos++;
      let right = parseTerm();
      if (c === '+') left += right; else left -= right;
    } else break;
  }
  return left;
}
function parseTerm() {
  let left = parseFactor();
  while (true) {
    skipWhitespace();
    let c = s[pos];
    if (c === '*' || c === '/') {
      pos++;
      let right = parseFactor();
      if (c === '*') left *= right;
      else {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      }
    } else break;
  }
  return left;
}
function parseFactor() {
  skipWhitespace();
  let sign = 1;
  if (s[pos] === '-') { sign = -1; pos++; }
  else if (s[pos] === '+') { pos++; }
  let value = parsePrimary();
  return sign * value;
}
function parsePrimary() {
  skipWhitespace();
  let start = pos;
  // parse number
  let hasDigits = false;
  while (pos < s.length && s[pos] >= '0' && s[pos] <= '9') { pos++; hasDigits = true; }
  if (pos < s.length && s[pos] === '.') {
    pos++;
    while (pos < s.length && s[pos] >= '0' && s[pos] <= '9') { pos++; hasDigits = true; }
  }
  if (!hasDigits) throw new Error('Expected number');
  let numStr = s.slice(start, pos);
  let value = parseFloat(numStr);
  // percent postfix
  while (true) {
    skipWhitespace();
    if (s[pos] === '%') {
      pos++;
      value = value / 100;
    } else break;
  }
  return value;
}
But parseFactor with unary minus: parseFactor handles sign before parsePrimary. However percent should apply after unary? Our parseFactor currently: sign then parsePrimary. parsePrimary handles percent. So "-5%" -> sign=-1, parsePrimary returns 5% = 0.05, then sign*0.05 = -0.05. Good. But "5%-" maybe parseExpression left=parseTerm -> parseFactor -> parsePrimary 5% =0.05, then sees '-' in parseExpression, consumes, right=parseTerm -> parseFactor at end? Error. Fine.

Need parseExpression after parseTerm. But parseFactor handles unary minus. Problem: parseExpression calls parseTerm, parseTerm calls parseFactor. parseFactor sees '-' and consumes. But parseExpression also sees '-' as binary. How to distinguish? In parseExpression, after left=parseTerm, it checks next char. If next char is '-', it consumes as binary and calls parseTerm. parseTerm calls parseFactor. parseFactor may see unary minus if there is another '-'. For "5-3", parseExpression left=parseTerm -> parseFactor sees '5' (no sign), returns 5. Then sees '-', consumes, right=parseTerm -> parseFactor sees '3', returns 3. Good. For "-5+3", parseExpression left=parseTerm -> parseFactor sees '-' sign, consumes, parsePrimary 5 -> -5. Then sees '+', consumes, right=parseTerm -> 3. result -2. Good. For "5--3", parseExpression left=5, sees '-', consumes, right=parseTerm -> parseFactor sees '-' sign, consumes, parsePrimary 3 -> -3. result 5 - (-3)=8. Good. For "5+-3", parseExpression left=5, sees '+', consumes, right=parseTerm -> parseFactor sees '-' -> -3. result 2. Good.

Need parseExpression handle end. If expression empty, maybe return 0? We'll set expr = '0' before evaluate if empty. But parser should handle empty? We'll ensure expr not empty. If expr ends with operator, parseTerm after operator might call parseFactor at end and parsePrimary throws. Could trim trailing operators before evaluate. Or parser could treat missing right as 0. Let's trim trailing operators? But if expr "5+" -> trim '+' -> "5". If expr "5*" -> "5". If expr "5/" -> "5". If expr "5+-" -> trim trailing operators? Need maybe remove all trailing operators. Could do while last char is operator, remove. But if expr is "-" only, remove -> empty -> 0. Good. If expr is "5%" no trim. If expr is "5+%" ends with '%' not operator, evaluate "5+%" -> parser: left 5, sees '+', right=parseTerm -> parseFactor -> parsePrimary at '%'? parsePrimary expects number, but '%' no number. Error. Could percent button after operator append '0%'. So "5+0%". Good. If user typed "5+%" via keyboard after operator, percent button appends '0%'? We'll implement percent button: if last char is operator, append '0%'. Good.

Need parsePrimary percent: while next '%' consume and divide by 100. But if expression has "5%2" parsePrimary returns 0.05, then parseExpression sees next char '2' not operator -> error. Could allow implicit multiplication? Not necessary.

Need evaluate function:
function evaluateExpression(s) {
  if (s === '' || s === 'Error') return 0? Actually if expr empty, result 0.
  // trim trailing operators
  let trimmed = s;
  while (trimmed && isOperator(trimmed[trimmed.length-1])) {
    trimmed = trimmed.slice(0, -1);
  }
  if (trimmed === '') return 0;
  // parse
  let pos = 0;
  function skipWhitespace() { while (pos < trimmed.length && trimmed[pos] === ' ') pos++; }
  function peek() { skipWhitespace(); return trimmed[pos]; }
  function parseExpression() { ... }
  // Need use closure variables. Could implement as nested functions with shared pos.
  ...
  let result = parseExpression();
  skipWhitespace();
  if (pos < trimmed.length) throw new Error('Unexpected token');
  if (!isFinite(result)) throw new Error('Error');
  return result;
}
Need division by zero: in parseTerm, if right === 0, throw. But if right is -0? 0. Use right === 0. If left/0 -> error. What about 0/0? error. Good.
Need handle percent: value /= 100. If multiple percent, loop.

Need format result. Use function formatNumber(n):
  if (!isFinite(n)) return 'Error';
  let s = n.toPrecision(12);
  // Remove trailing zeros? toPrecision may produce "0.300000000000" etc. Better:
  let rounded = parseFloat(n.toPrecision(12));
  let str = rounded.toString();
  // Avoid exponential? toString may use exponential for large/small. Acceptable? Calculator display maybe okay.
  return str;
But if n is -0? toString "0". Good.
Need maybe limit length? Not required.

Need display. Use a div with id="display". Use CSS. Need maybe show expression. We'll use display text. On button press, updateDisplay. Need maybe show current expr or 0. On equals, show result. On error, show Error. Need maybe if expr empty display "0". Use textContent.

Need keyboard handling. Need map keys. Need prevent default for keys. Need handle '=' and Enter. Need handle 'Backspace'. Need handle 'Escape' clear. Need handle 'c' clear. Need handle 'C'. Need handle 'x' multiply? Could map 'x' to '*'. Need handle 'X'. Need handle '%' percent. Need handle '.' decimal. Need handle digits. Need handle operators + - * /. Need maybe handle 'Delete' clear? Not required. Need handle keydown event. Use event.key. For 'Enter' or '=' -> equals. For 'Backspace' -> backspace. For 'Escape' or 'c' -> clear. For digits -> append. For '.' -> decimal. For '+' '-' '*' '/' -> operator. For '%' -> percent. Need prevent default for these keys. Also maybe if key is 'x' -> '*'. Need handle 'X'. Need handle 'C' clear. Need handle 'c' clear. But if user presses 'c' as digit? no. Good.

Need mouse. Buttons with data-action. Could use onclick. Need maybe button values. We'll create buttons:
Row1: C, backspace, %, /
Row2: 7 8 9 *
Row3: 4 5 6 -
Row4: 1 2 3 +
Row5: 0 (span 2?), ., =
Maybe layout: 
[Clear] [Backspace] [%] [÷]
[7] [8] [9] [×]
[4] [5] [6] [−]
[1] [2] [3] [+]
[0] [.] [=]
Need 0 span 2? Could use grid. Let's design 4 columns. Row5: 0 span 2, decimal, equals? Actually equals maybe span 2? Let's do:
Row1: Clear, Backspace, %, ÷
Row2: 7,8,9,×
Row3: 4,5,6,−
Row4: 1,2,3,+
Row5: 0 (span 2), ., =
That's 4 columns. Row5 has 0 span 2, decimal, equals -> 4 columns? 0 span 2 + decimal + equals = 4. Good. But equals only one cell. Fine.

Need CSS. Use dark theme maybe. Need display. Use button styles. Need no libraries. Need maybe use CSS grid. Use body flex center. Calculator width 320px. Buttons height 60px. Display height 80px. Use font-size. Need responsive? Not necessary.

Need implement JS. Let's write carefully.

HTML structure:
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Calculator</title>
<style>...</style>
</head>
<body>
<div class="calculator">
  <div id="display" class="display">0</div>
  <div class="buttons">
    <button data-action="clear">C</button>
    <button data-action="backspace">⌫</button>
    <button data-action="percent">%</button>
    <button data-action="operator" data-value="/">÷</button>
    <button data-action="digit" data-value="7">7</button>
    ...
  </div>
</div>
<script>...</script>
</body>
</html>

Need CSS. Use box-sizing. Use user-select none. Buttons cursor pointer. Use transition. Use grid gap. Use display flex align right. Use overflow hidden. Use monospace? Maybe not.

Need JS. Let's define state:
let expr = '';
let justEvaluated = false;

const display = document.getElementById('display');

function updateDisplay() {
  if (expr === '') display.textContent = '0';
  else if (expr === 'Error') display.textContent = 'Error';
  else display.textContent = expr;
}

But if expr is result after equals, display shows expr. Good.

Need maybe if expr length > 15, display font smaller? Not required. Could use CSS overflow hidden.

Functions:
function isDigit(c) { return c >= '0' && c <= '9'; }
function isOperator(c) { return c === '+' || c === '-' || c === '*' || c === '/'; }

function appendDigit(d) {
  if (expr === 'Error') expr = '';
  if (justEvaluated) {
    expr = d;
    justEvaluated = false;
  } else {
    // if expr ends with '%'