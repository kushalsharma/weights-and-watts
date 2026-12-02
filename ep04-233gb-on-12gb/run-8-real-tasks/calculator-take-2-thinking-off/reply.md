```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Calculator</title>
<style>
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  body {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 100vh;
    background: #1e1e2f;
  }
  .calculator {
    background: #2b2b3d;
    border-radius: 16px;
    padding: 20px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    width: 340px;
  }
  .display {
    background: #1a1a2a;
    color: #fff;
    font-size: 2.2em;
    text-align: right;
    padding: 15px 20px;
    border-radius: 10px;
    margin-bottom: 20px;
    min-height: 70px;
    display: flex;
    align-items: flex-end;
    justify-content: flex-end;
    word-break: break-all;
    overflow: hidden;
  }
  .buttons {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
  }
  button {
    border: none;
    border-radius: 10px;
    font-size: 1.2em;
    padding: 18px 0;
    cursor: pointer;
    color: #fff;
    background: #3a3a52;
    transition: background 0.15s, transform 0.1s;
    user-select: none;
  }
  button:hover {
    background: #4a4a68;
  }
  button:active {
    transform: scale(0.96);
  }
  .operator {
    background: #505070;
  }
  .operator:hover {
    background: #606090;
  }
  .equals {
    background: #ff8c42;
  }
  .equals:hover {
    background: #ff9c62;
  }
  .clear {
    background: #c0392b;
  }
  .clear:hover {
    background: #e04a3a;
  }
  .span-2 {
    grid-column: span 2;
  }
</style>
</head>
<body>
<div class="calculator">
  <div class="display" id="display">0</div>
  <div class="buttons">
    <button class="clear" data-action="clear">C</button>
    <button data-action="backspace">⌫</button>
    <button class="operator" data-action="percent">%</button>
    <button class="operator" data-action="divide">÷</button>

    <button data-action="digit" data-value="7">7</button>
    <button data-action="digit" data-value="8">8</button>
    <button data-action="digit" data-value="9">9</button>
    <button class="operator" data-action="multiply">×</button>

    <button data-action="digit" data-value="4">4</button>
    <button data-action="digit" data-value="5">5</button>
    <button data-action="digit" data-value="6">6</button>
    <button class="operator" data-action="subtract">−</button>

    <button data-action="digit" data-value="1">1</button>
    <button data-action="digit" data-value="2">2</button>
    <button data-action="digit" data-value="3">3</button>
    <button class="operator" data-action="add">+</button>

    <button class="span-2" data-action="digit" data-value="0">0</button>
    <button data-action="decimal">.</button>
    <button class="equals" data-action="equals">=</button>
  </div>
</div>

<script>
  const display = document.getElementById('display');
  let currentInput = '0';
  let previousInput = '';
  let operator = null;
  let waitingForOperand = false;
  let errorState = false;

  function updateDisplay() {
    display.textContent = currentInput;
  }

  function resetCalculator() {
    currentInput = '0';
    previousInput = '';
    operator = null;
    waitingForOperand = false;
    errorState = false;
    updateDisplay();
  }

  function inputDigit(digit) {
    if (errorState) resetCalculator();
    if (waitingForOperand) {
      currentInput = digit;
      waitingForOperand = false;
    } else {
      if (currentInput === '0') {
        currentInput = digit;
      } else {
        currentInput += digit;
      }
    }
    updateDisplay();
  }

  function inputDecimal() {
    if (errorState) resetCalculator();
    if (waitingForOperand) {
      currentInput = '0.';
      waitingForOperand = false;
    } else if (!currentInput.includes('.')) {
      currentInput += '.';
    }
    updateDisplay();
  }

  function backspace() {
    if (errorState) {
      resetCalculator();
      return;
    }
    if (waitingForOperand) {
      currentInput = '0';
      waitingForOperand = false;
    } else {
      currentInput = currentInput.slice(0, -1);
      if (currentInput === '' || currentInput === '-') currentInput = '0';
    }
    updateDisplay();
  }

  function performCalculation() {
    const a = parseFloat(previousInput);
    const b = parseFloat(currentInput);
    let result;
    switch (operator) {
      case 'add': result = a + b; break;
      case 'subtract': result = a - b; break;
      case 'multiply': result = a * b; break;
      case 'divide':
        if (b === 0) {
          currentInput = 'Error';
          errorState = true;
          operator = null;
          waitingForOperand = false;
          updateDisplay();
          return;
        }
        result = a / b;
        break;
      default: return;
    }
    currentInput = String(result);
    if (!isFinite(result)) {
      currentInput = 'Error';
      errorState = true;
    }
    operator = null;
    waitingForOperand = true;
    updateDisplay();
  }

  function handleOperator(op) {
    if (errorState) resetCalculator();
    if (operator && waitingForOperand) {
      operator = op;
      return;
    }
    if (operator && !waitingForOperand) {
      performCalculation();
      if (errorState) return;
      operator = op;
      previousInput = currentInput;
      waitingForOperand = true;
      return;
    }
    previousInput = currentInput;
    operator = op;
    waitingForOperand = true;
  }

  function percent() {
    if (errorState) resetCalculator();
    let value = parseFloat(currentInput);
    if (isNaN(value)) return;
    currentInput = String(value / 100);
    updateDisplay();
  }

  function equals() {
    if (errorState) return;
    if (operator && previousInput !== '' && !waitingForOperand) {
      performCalculation();
    } else if (operator && previousInput !== '' && waitingForOperand) {
      // apply operator to current value as second operand
      performCalculation();
    }
  }

  function handleButtonClick(action, value) {
    switch (action) {
      case 'digit': inputDigit(value); break;
      case 'decimal': inputDecimal(); break;
      case 'clear': resetCalculator(); break;
      case 'backspace': backspace(); break;
      case 'percent': percent(); break;
      case 'add': handleOperator('add'); break;
      case 'subtract': handleOperator('subtract'); break;
      case 'multiply': handleOperator('multiply'); break;
      case 'divide': handleOperator('divide'); break;
      case 'equals': equals(); break;
    }
  }

  document.querySelector('.buttons').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.action;
    const value = btn.dataset.value;
    handleButtonClick(action, value);
  });

  document.addEventListener('keydown', (e) => {
    const key = e.key;
    if (/^[0-9]$/.test(key)) {
      inputDigit(key);
    } else if (key === '.') {
      inputDecimal();
    } else if (key === '+' || key === '=') {
      if (key === '+') handleOperator('add');
      else equals();
    } else if (key === '-') {
      handleOperator('subtract');
    } else if (key === '*' || key.toLowerCase() === 'x') {
      handleOperator('multiply');
    } else if (key === '/') {
      handleOperator('divide');
    } else if (key === '%') {
      percent();
    } else if (key === 'Backspace') {
      backspace();
    } else if (key === 'Escape' || key === 'Delete' || key.toLowerCase() === 'c') {
      resetCalculator();
    } else if (key === 'Enter') {
      equals();
    }
  });

  updateDisplay();
</script>
</body>
</html>
```