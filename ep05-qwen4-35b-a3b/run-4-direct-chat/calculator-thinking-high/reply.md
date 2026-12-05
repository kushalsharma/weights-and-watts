<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Calculator</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "Segoe UI", Arial, sans-serif;
    background: #1e1e2e;
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 100vh;
  }
  .calculator {
    background: #2a2a3d;
    padding: 20px;
    border-radius: 16px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    width: 320px;
  }
  #display {
    width: 100%;
    height: 70px;
    background: #1a1a28;
    color: #fff;
    font-size: 2rem;
    text-align: right;
    padding: 0 15px;
    border: none;
    border-radius: 10px;
    margin-bottom: 15px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    overflow: hidden;
    white-space: nowrap;
  }
  .buttons {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
  }
  button {
    height: 60px;
    font-size: 1.3rem;
    border: none;
    border-radius: 10px;
    background: #3d3d55;
    color: #fff;
    cursor: pointer;
    transition: background 0.15s, transform 0.05s;
  }
  button:hover { background: #4d4d6a; }
  button:active, button.pressed { background: #6a6a8f; transform: scale(0.96); }
  button.op { background: #ff9f43; color: #1e1e2e; }
  button.op:hover { background: #ffb56b; }
  button.fn { background: #576574; }
  button.fn:hover { background: #6c7b8d; }
  button.eq { background: #ee5253; grid-column: span 2; }
  button.eq:hover { background: #f47575; }
</style>
</head>
<body>
<div class="calculator">
  <div id="display">0</div>
  <div class="buttons">
    <button class="fn" data-key="clear">C</button>
    <button class="fn" data-key="backspace">&#9003;</button>
    <button class="fn" data-key="percent">%</button>
    <button class="op" data-key="/">÷</button>

    <button data-key="7">7</button>
    <button data-key="8">8</button>
    <button data-key="9">9</button>
    <button class="op" data-key="*">×</button>

    <button data-key="4">4</button>
    <button data-key="5">5</button>
    <button data-key="6">6</button>
    <button class="op" data-key="-">−</button>

    <button data-key="1">1</button>
    <button data-key="2">2</button>
    <button data-key="3">3</button>
    <button class="op" data-key="+">+</button>

    <button data-key="0">0</button>
    <button data-key=".">.</button>
    <button class="eq" data-key="=">=</button>
  </div>
</div>

<script>
(function () {
  var display = document.getElementById("display");
  var current = "0";      // current input string
  var previous = null;    // stored operand (number)
  var operator = null;    // pending operator
  var resetNext = false;  // next digit starts a new number
  var error = false;

  function updateDisplay() {
    display.textContent = error ? "Error" : current;
  }

  function clearAll() {
    current = "0";
    previous = null;
    operator = null;
    resetNext = false;
    error = false;
    updateDisplay();
  }

  function resetError() {
    if (error) clearAll();
  }

  function inputDigit(d) {
    resetError();
    if (error) return;
    if (resetNext) {
      current = d;
      resetNext = false;
    } else if (current === "0") {
      current = d;
    } else {
      if (current.replace(/[-.]/g, "").length >= 12) return;
      current += d;
    }
    updateDisplay();
  }

  function inputDecimal() {
    resetError();
    if (error) return;
    if (resetNext) {
      current = "0.";
      resetNext = false;
    } else if (current.indexOf(".") === -1) {
      current += ".";
    }
    updateDisplay();
  }

  function backspace() {
    resetError();
    if (error) return;
    if (resetNext) return;
    if (current.length > 1) {
      current = current.slice(0, -1);
    } else {
      current = "0";
    }
    updateDisplay();
  }

  function percent() {
    resetError();
    if (error) return;
    current = String(parseFloat(current) / 100);
    updateDisplay();
  }

  function compute(a, b, op) {
    switch (op) {
      case "+": return a + b;
      case "-": return a - b;
      case "*": return a * b;
      case "/":
        if (b === 0) {
          error = true;
          current = "0";
          previous = null;
          operator = null;
          return null;
        }
        return a / b;
    }
    return b;
  }

  function setResult(n) {
    // Limit precision to avoid ugly floating point artifacts
    var s = String(parseFloat(n.toPrecision(12)));
    current = s;
  }

  function setOperator(op) {
    resetError();
    if (error) return;
    if (operator !== null && !resetNext) {
      var result = compute(previous, parseFloat(current), operator);
      if (error) { updateDisplay(); return; }
      previous = result;
      setResult(result);
    } else {
      if (previous === null) previous = parseFloat(current);
    }
    operator = op;
    resetNext = true;
    updateDisplay();
  }

  function equals() {
    resetError();
    if (error) return;
    if (operator === null) return;
    var result = compute(previous, parseFloat(current), operator);
    if (error) { updateDisplay(); return; }
    previous = result;
    operator = null;
    setResult(result);
    resetNext = true;
    updateDisplay();
  }

  function handle(key) {
    if (/^[0-9]$/.test(key)) inputDigit(key);
    else if (key === ".") inputDecimal();
    else if (key === "+" || key === "-" || key === "*" || key === "/") setOperator(key);
    else if (key === "=") equals();
    else if (key === "%") percent();
    else if (key === "backspace") backspace();
    else if (key === "clear") clearAll();
  }

  // Mouse
  document.querySelector(".buttons").addEventListener("click", function (e) {
    var btn = e.target.closest("button");
    if (btn) handle(btn.getAttribute("data-key"));
  });

  // Keyboard
  document.addEventListener("keydown", function (e) {
    var key = e.key;
    var mapped = null;

    if (/^[0-9]$/.test(key)) mapped = key;
    else if (key === "." || key === ",") mapped = ".";
    else if (key === "+" || key === "-" || key === "*" || key === "/") mapped = key;
    else if (key === "%" ) mapped = "%";
    else if (key === "Enter" || key === "=") mapped = "=";
    else if (key === "Backspace") mapped = "backspace";
    else if (key === "Escape" || key === "c" || key === "C" || key === "Delete") mapped = "clear";

    if (mapped) {
      e.preventDefault();
      handle(mapped);
      flashButton(mapped);
    }
  });

  function flashButton(key) {
    var selector = key === "backspace" ? '[data-key="backspace"]'
                 : key === "clear" ? '[data-key="clear"]'
                 : '[data-key="' + CSS.escape(key) + '"]';
    var btn = document.querySelector(selector);
    if (!btn) return;
    btn.classList.add("pressed");
    setTimeout(function () { btn.classList.remove("pressed"); }, 120);
  }

  updateDisplay();
})();
</script>
</body>
</html>