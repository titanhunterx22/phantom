(function () {
  'use strict';

  function tokenize(expression) {
    const tokens = [];
    let index = 0;

    while (index < expression.length) {
      if (/\s/.test(expression[index])) {
        index += 1;
        continue;
      }

      const rest = expression.slice(index);
      const number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
      if (number) {
        tokens.push({ type: 'number', value: Number(number[0]) });
        index += number[0].length;
        continue;
      }

      const operator = expression[index];
      if ('+-*/^()'.includes(operator)) {
        tokens.push({ type: operator, value: operator });
        index += 1;
        continue;
      }

      throw new Error('Unsupported character in expression.');
    }

    return tokens;
  }

  function evaluateExpression(expression) {
    const tokens = tokenize(expression);
    let cursor = 0;

    function primary() {
      const token = tokens[cursor];
      if (!token) throw new Error('Incomplete expression.');

      if (token.type === 'number') {
        cursor += 1;
        return token.value;
      }

      if (token.type === '(') {
        cursor += 1;
        const value = addSub();
        if (!tokens[cursor] || tokens[cursor].type !== ')') {
          throw new Error('Missing closing bracket.');
        }
        cursor += 1;
        return value;
      }

      throw new Error('Expected a number.');
    }

    function unary() {
      const token = tokens[cursor];
      if (token && (token.type === '+' || token.type === '-')) {
        cursor += 1;
        const value = unary();
        return token.type === '-' ? -value : value;
      }
      return primary();
    }

    function power() {
      const left = unary();
      if (tokens[cursor] && tokens[cursor].type === '^') {
        cursor += 1;
        return Math.pow(left, power());
      }
      return left;
    }

    function multiplyDivide() {
      let value = power();
      while (tokens[cursor] && (tokens[cursor].type === '*' || tokens[cursor].type === '/')) {
        const operator = tokens[cursor++].type;
        const right = power();
        if (operator === '/' && right === 0) throw new Error('Division by zero.');
        value = operator === '*' ? value * right : value / right;
      }
      return value;
    }

    function addSub() {
      let value = multiplyDivide();
      while (tokens[cursor] && (tokens[cursor].type === '+' || tokens[cursor].type === '-')) {
        const operator = tokens[cursor++].type;
        const right = multiplyDivide();
        value = operator === '+' ? value + right : value - right;
      }
      return value;
    }

    if (!tokens.length) throw new Error('No expression supplied.');
    const result = addSub();
    if (cursor !== tokens.length) throw new Error('Could not read the full expression.');
    if (!Number.isFinite(result)) throw new Error('The result is not finite.');
    return result;
  }

  function cleanNumber(value) {
    return Number(value.toFixed(6)).toString();
  }

  function extractMeasurements(text) {
    const pattern = /(-?(?:\d+(?:\.\d*)?|\.\d+))\s*(m\/s(?:\^?2|²)?|km\/h|kilograms?|kg|grams?|g|centimeters?|centimetres?|kilometers?|kilometres?|cm|km|newtons?|n|seconds?|secs?|s|meters?|metres?|m)(?=$|[^a-z])/gi;
    const values = [];
    let match;

    while ((match = pattern.exec(text)) !== null) {
      const raw = match[2].toLowerCase().replace(/\s/g, '');
      let unit = raw;
      let value = Number(match[1]);

      if (raw === 'g' || raw === 'gram' || raw === 'grams') {
        unit = 'kg';
        value /= 1000;
      } else if (raw === 'cm' || raw.startsWith('centimeter') || raw.startsWith('centimetre')) {
        unit = 'm';
        value /= 100;
      } else if (raw === 'km' || raw.startsWith('kilometer') || raw.startsWith('kilometre')) {
        unit = 'm';
        value *= 1000;
      } else if (raw === 'n' || raw.startsWith('newton')) {
        unit = 'N';
      } else if (raw === 's' || raw.startsWith('sec')) {
        unit = 's';
      } else if (raw.startsWith('kg') || raw.startsWith('kilogram')) {
        unit = 'kg';
      } else if (raw === 'm/s2' || raw === 'm/s^2' || raw === 'm/s²') {
        unit = 'm/s²';
      } else if (raw === 'm/s' || raw === 'km/h') {
        unit = raw;
        if (raw === 'km/h') value = value / 3.6;
      } else {
        unit = 'm';
      }

      values.push({ value, unit, original: match[0] });
    }
    return values;
  }

  function first(values, unit) {
    return values.find((item) => item.unit === unit);
  }

  function result(title, value, unit, steps, formula) {
    return {
      status: 'solved',
      title,
      value: cleanNumber(value),
      unit: unit || '',
      answer: cleanNumber(value) + (unit ? ' ' + unit : ''),
      formula,
      steps
    };
  }


  function solveLinearEquation(source) {
    const match = source.match(/(?:solve|find|work out)\s+(?:for\s+)?([0-9xX+\-*/^().\s]+?)\s*=\s*([0-9xX+\-*/^().\s]+?)(?:[?.]|$)/i);
    if (!match || !/[x]/i.test(match[1] + match[2])) return null;

    function normalise(side) {
      return side.trim()
        .replace(/(\d)\s*x/gi, '$1*x')
        .replace(/x\s*(\d)/gi, 'x*$1')
        .replace(/(\d)\s*\(/g, '$1*(')
        .replace(/\)\s*(\d|x)/gi, ')*$1');
    }

    function at(side, x) {
      return evaluateExpression(normalise(side).replace(/x/gi, '(' + x + ')'));
    }

    try {
      const h0 = at(match[1], 0) - at(match[2], 0);
      const h1 = at(match[1], 1) - at(match[2], 1);
      const h2 = at(match[1], 2) - at(match[2], 2);
      const slope = h1 - h0;
      const secondDifference = h2 - 2 * h1 + h0;

      if (Math.abs(secondDifference) > 1e-7) {
        return { status: 'unsupported', reason: 'This equation is not linear. The current equation solver only handles linear equations.' };
      }
      if (Math.abs(slope) < 1e-10) {
        return { status: 'unsupported', reason: 'This equation has no single unique value for x.' };
      }

      const answer = -h0 / slope;
      return result('Linear equation', answer, '', [
        'Rearrange the equation so the terms containing x can be isolated.',
        'Evaluate the linear expression and solve for the unknown.',
        'The solution is x = ' + cleanNumber(answer) + '.'
      ], match[1].trim() + ' = ' + match[2].trim());
    } catch (error) {
      return { status: 'unsupported', reason: 'The equation could not be parsed safely: ' + error.message };
    }
  }

  function solve(text) {
    const source = String(text || '').replace(/\s+/g, ' ').trim();
    if (!source) return { status: 'unsupported', reason: 'No question text was found.' };

    const equationResult = solveLinearEquation(source);
    if (equationResult) return equationResult;

    const measurements = extractMeasurements(source);
    const force = first(measurements, 'N');
    const mass = first(measurements, 'kg');
    const distance = first(measurements, 'm');
    const time = first(measurements, 's');
    const velocity = first(measurements, 'm/s');
    const acceleration = first(measurements, 'm/s²');
    const lower = source.toLowerCase();

    if (/\b(work done|calculate the work|work required)\b/.test(lower) && force && distance) {
      const answer = force.value * distance.value;
      return result('Work done', answer, 'J', [
        'Use work = force × distance.',
        'Substitute the values: ' + cleanNumber(force.value) + ' × ' + cleanNumber(distance.value) + '.',
        'Multiply to obtain ' + cleanNumber(answer) + ' joules.'
      ], 'W = F × d');
    }

    if (/\b(speed|average speed|velocity)\b/.test(lower) && distance && time) {
      const answer = distance.value / time.value;
      return result('Average speed', answer, 'm/s', [
        'Use speed = distance ÷ time.',
        'Substitute the values: ' + cleanNumber(distance.value) + ' ÷ ' + cleanNumber(time.value) + '.',
        'The average speed is ' + cleanNumber(answer) + ' metres per second.'
      ], 'v = d ÷ t');
    }

    if (/\b(force|resultant force)\b/.test(lower) && mass && acceleration) {
      const answer = mass.value * acceleration.value;
      return result('Force', answer, 'N', [
        'Use force = mass × acceleration.',
        'Substitute the values: ' + cleanNumber(mass.value) + ' × ' + cleanNumber(acceleration.value) + '.',
        'The force is ' + cleanNumber(answer) + ' newtons.'
      ], 'F = m × a');
    }

    if (/\b(weight|gravitational force)\b/.test(lower) && mass) {
      const gravity = 9.81;
      const answer = mass.value * gravity;
      return result('Weight', answer, 'N', [
        'Use weight = mass × gravitational field strength.',
        'Using g = 9.81 N/kg: ' + cleanNumber(mass.value) + ' × 9.81.',
        'The weight is ' + cleanNumber(answer) + ' newtons.'
      ], 'F = m × g');
    }

    if (/\b(gravitational potential energy|potential energy)\b/.test(lower) && mass && distance) {
      const answer = mass.value * 9.81 * distance.value;
      return result('Gravitational potential energy', answer, 'J', [
        'Use GPE = mass × gravitational field strength × height.',
        'Substitute the values: ' + cleanNumber(mass.value) + ' × 9.81 × ' + cleanNumber(distance.value) + '.',
        'The gravitational potential energy is ' + cleanNumber(answer) + ' joules.'
      ], 'GPE = m × g × h');
    }

    if (/\b(kinetic energy)\b/.test(lower) && mass && velocity) {
      const answer = 0.5 * mass.value * velocity.value * velocity.value;
      return result('Kinetic energy', answer, 'J', [
        'Use kinetic energy = ½ × mass × speed².',
        'Substitute the values: 0.5 × ' + cleanNumber(mass.value) + ' × ' + cleanNumber(velocity.value) + '².',
        'The kinetic energy is ' + cleanNumber(answer) + ' joules.'
      ], 'KE = ½mv²');
    }

    const expressionMatch = source.match(/(?:calculate|evaluate|work out|simplify)\s*[:=]?\s*(-?(?:\d+(?:\.\d*)?|\.\d+)(?:\s*[+\-*/^()]\s*-?(?:\d+(?:\.\d*)?|\.\d+))+)/i)
      || source.match(/(-?(?:\d+(?:\.\d*)?|\.\d+)\s*[+\-*/]\s*-?(?:\d+(?:\.\d*)?|\.\d+)(?:\s*[+\-*/^()]\s*-?(?:\d+(?:\.\d*)?|\.\d+))*)/);

    if (expressionMatch) {
      try {
        const expression = expressionMatch[1].trim();
        const answer = evaluateExpression(expression);
        return result('Calculation', answer, '', [
          'Evaluate the expression using the order of operations.',
          expression + ' = ' + cleanNumber(answer) + '.'
        ], expression);
      } catch (error) {
        return { status: 'unsupported', reason: error.message };
      }
    }

    return {
      status: 'unsupported',
      reason: 'This question was detected, but the current maths and physics solver does not support its method yet.'
    };
  }

  globalThis.PHANTOM_SOLVER = {
    solve,
    evaluateExpression
  };
})();