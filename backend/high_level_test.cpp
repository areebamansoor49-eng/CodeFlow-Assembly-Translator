#include "lexer.h"
#include "parser.h"
#include "tac_generator.h"
#include "high_level_generator.h"

#include <iostream>
#include <string>

void runTest(
    const std::string& title,
    const std::string& source
) {
    std::cout << "\n========================================\n";
    std::cout << title << "\n";
    std::cout << "========================================\n";

    Lexer lexer;
    Parser parser;
    TACGenerator tacGenerator;
    HighLevelGenerator highLevelGenerator;

    std::vector<Token> tokens = lexer.tokenize(source);

    ParseResult parseResult = parser.parse(tokens);

    if (!parseResult.valid) {
        std::cout << "Parser failed.\n";
        return;
    }

    TACResult tacResult = tacGenerator.generate(parseResult);

    if (!tacResult.valid) {
        std::cout << "TAC generation failed.\n";
        return;
    }

    HighLevelResult highResult =
        highLevelGenerator.generate(tacResult);

    if (!highResult.valid) {
        std::cout << "High-level generation failed.\n";
        return;
    }

    std::cout << "Status: SUCCESS\n";
    std::cout << "\nGenerated High-Level Code:\n\n";

    for (const std::string& line : highResult.code) {
        std::cout << line << "\n";
    }
}

int main() {

    runTest(
        "TEST 1: BASIC ARITHMETIC",
        "MOV AX, 5\n"
        "MOV BX, 10\n"
        "ADD AX, BX\n"
        "INC AX\n"
    );

    runTest(
        "TEST 2: WHILE LOOP",
        "LOOP1:\n"
        "CMP AX, BX\n"
        "JGE DONE\n"
        "INC AX\n"
        "JMP LOOP1\n"
        "DONE:\n"
    );

    runTest(
        "TEST 3: IF ELSE",
        "CMP AX, BX\n"
        "JGE ELSE1\n"
        "MOV CX, 1\n"
        "JMP ENDIF\n"
        "ELSE1:\n"
        "MOV CX, 0\n"
        "ENDIF:\n"
    );

    runTest(
        "TEST 4: FALLBACK GOTO",
        "JMP FINISH\n"
        "MOV AX, 5\n"
        "FINISH:\n"
    );

    return 0;
}