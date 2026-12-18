# CodeFlow — Assembly to High-Level Code Translator

**A C++-based Assembly to High-Level Code Translator using Three-Address Code (TAC).**

CodeFlow is a compiler construction project that translates a supported subset of assembly language into readable high-level code. It demonstrates the major phases of a compiler through lexical analysis, syntax analysis, intermediate code generation, and high-level code generation.

The project also provides a web-based interface where users can enter assembly instructions and inspect tokens, syntax diagnostics, TAC quadruples, and the generated high-level output.

## Live Demo

**Production URL:** https://assembly-high-level-translator.vercel.app

## Project Overview

Assembly language represents program logic through low-level instructions, registers, labels, and jumps. CodeFlow makes this logic easier to understand by converting supported assembly instructions into structured high-level statements.

The translator follows a multi-stage compilation pipeline:

```text
Assembly Source Code
        |
        v
  Lexical Analysis
        |
        v
  Syntax Analysis
        |
        v
 Three-Address Code
        |
        v
High-Level Code Generation
        |
        v
  Readable Output
```

## Key Features

- **Lexical Analysis:** Identifies instructions, registers, numbers, labels, commas, and invalid symbols.
- **Syntax Analysis:** Validates instruction formats, operand counts, and label references.
- **TAC Generation:** Converts validated assembly instructions into intermediate quadruple representation.
- **High-Level Code Generation:** Recognizes supported loop and conditional jump patterns and converts them into structured code.
- **Error Diagnostics:** Reports invalid tokens and syntax errors with line and column information.
- **Interactive Web Interface:** Displays tokens, syntax results, TAC quadruples, and generated code.
- **C++ Compiler Backend:** Processes assembly input through the implemented compiler phases.
- **REST API:** Connects the frontend with the C++ translation engine.

## Supported Assembly Instructions

| Category | Instructions |
|---|---|
| Data Transfer | MOV |
| Arithmetic | ADD, SUB, MUL |
| Increment / Decrement | INC, DEC |
| Comparison | CMP |
| Unconditional Jump | JMP |
| Conditional Jumps | JE, JNE, JL, JG, JLE, JGE |

**Supported Registers:** AX, BX, CX, DX

**Supported Constants:**
- Decimal numbers
- Hexadecimal numbers
- Binary numbers

**Additional Support:**
- Labels and jump targets
- Semicolon (`;`) comments
- Line and column-based error reporting

## Example Translation

### Assembly Input

```asm
MOV AX, 0
MOV BX, 5

LOOP1:
CMP AX, BX
JGE DONE
ADD AX, 1
JMP LOOP1

DONE:
```

### Generated Three-Address Code

```text
ax = 0
bx = 5
loop1:
if ax >= bx goto done
ax = ax + 1
goto loop1
done:
```

### Generated High-Level Code

```cpp
ax = 0;
bx = 5;

while (ax < bx) {
    ax = ax + 1;
}
```

## Technology Stack

| Component | Technology |
|---|---|
| Compiler Backend | C++ |
| Frontend | HTML, CSS, JavaScript |
| Backend Server | Node.js |
| API Communication | REST API, JSON |
| Compiler Standard | C++17 |
| Deployment | Vercel |
| Version Control | Git and GitHub |

## Project Structure

```text
Assembly-High-Level-Translator/
│
├── backend/
│   ├── lexer.h
│   ├── lexer.cpp
│   ├── lexer_test.cpp
│   ├── parser.h
│   ├── parser.cpp
│   ├── parser_test.cpp
│   ├── tac_generator.h
│   ├── tac_generator.cpp
│   ├── tac_test.cpp
│   ├── high_level_generator.h
│   ├── high_level_generator.cpp
│   ├── high_level_test.cpp
│   └── main.cpp
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   ├── script.js
│   └── favicon.ico
│
├── server/
│   ├── server.js
│   └── Dockerfile
│
├── package.json
├── .gitignore
└── README.md
```

## Getting Started

### Prerequisites

Make sure the following tools are installed:

- C++ compiler supporting C++17 (GCC recommended)
- Node.js
- npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/areebamansoor49-eng/CodeFlow-Assembly-Translator.git
```

### 2. Navigate to the Project

```bash
cd CodeFlow-Assembly-Translator
```

### 3. Compile the C++ Backend

Run the following command from the project root:

```bash
g++ -std=c++17 -Wall -Wextra -Ibackend \
backend/main.cpp \
backend/lexer.cpp \
backend/parser.cpp \
backend/tac_generator.cpp \
backend/high_level_generator.cpp \
-o backend/compiler.exe
```

On Linux or macOS, replace the output filename with:

```bash
-o backend/compiler
```

### 4. Start the Application

```bash
npm install
npm start
```

Open the application in your browser:

```text
http://localhost:3000
```

## API Endpoints

The Node.js server exposes the following endpoints:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Checks server and compiler availability |
| POST | `/api/translate` | Translates assembly source code |

### Health Check

```http
GET /api/health
```

Example response:

```json
{
  "status": "online",
  "application": "CodeFlow",
  "engine": "C++",
  "compiler": "available"
}
```

### Translation Request

```http
POST /api/translate
Content-Type: application/json
```

Request body:

```json
{
  "code": "MOV AX, 5\nINC AX"
}
```

The API returns the translation result, including tokens, syntax analysis, TAC quadruples, and generated high-level code.

## Compiler Phases

### 1. Lexical Analysis

The lexer reads assembly source code character by character and classifies recognized lexemes into token categories. It also detects invalid symbols and records their source positions.

### 2. Syntax Analysis

The parser validates instruction formats, operand counts, operand types, and jump label references. It supports forward label references and reports syntax errors.

### 3. Three-Address Code Generation

The TAC generator converts validated instructions into quadruples:

```text
(op, arg1, arg2, result)
```

Comparison instructions are combined with their following conditional jumps to generate conditional TAC instructions.

### 4. High-Level Code Generation

The final phase analyzes TAC control-flow patterns and converts recognized structures into readable high-level code, including:

- While loops
- If/else structures
- Assignments and arithmetic expressions

Unrecognized control-flow patterns retain labels and goto statements as a fallback.

## Testing

The project includes separate test programs for the compiler phases:

| Test File | Component |
|---|---|
| `lexer_test.cpp` | Lexical analyzer |
| `parser_test.cpp` | Syntax analyzer |
| `tac_test.cpp` | TAC generator |
| `high_level_test.cpp` | High-level code generator |

Example test commands:

```bash
g++ -std=c++17 -Wall -Wextra -Ibackend backend/lexer.cpp backend/lexer_test.cpp -o backend/lexer_test.exe
./backend/lexer_test.exe
```

```bash
g++ -std=c++17 -Wall -Wextra -Ibackend backend/lexer.cpp backend/parser.cpp backend/parser_test.cpp -o backend/parser_test.exe
./backend/parser_test.exe
```

## Limitations

CodeFlow currently supports a defined subset of assembly instructions and simple control-flow patterns.

The following are outside the current implementation scope:

- Memory addressing modes
- Stack operations such as PUSH and POP
- Procedure calls
- Full x86 instruction set
- Advanced TAC optimization
- Nested loop and complex control-flow reconstruction

## Future Improvements

- Support for additional assembly instructions
- Nested loop and advanced conditional pattern recognition
- TAC optimization techniques
- Constant folding and dead-code elimination
- Support for additional assembly dialects

## Academic Context

**Course:** Compiler Construction  
**Project:** Assembly to High-Level Translator Using Three-Address Code  
**Implementation Language:** C++  
**Frontend:** HTML, CSS, JavaScript  
**Backend:** Node.js and C++

## Author

**Areeba Mansoor**

TEAM PARTNERS :
AMNA SAJID 
UMM-E-KULSOOM

GitHub: [@areebamansoor49-eng](https://github.com/areebamansoor49-eng)

---

*CodeFlow — Bridging Low-Level Assembly and Readable High-Level Code through Three-Address Code.*