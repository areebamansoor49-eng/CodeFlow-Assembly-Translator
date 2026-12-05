
#include "parser.h"
#include <cctype>
#include <unordered_set>
#include <unordered_map>
#include <algorithm>

using namespace std;

namespace {

const unordered_set<string> supportedInstructions = {
    "MOV", "ADD", "SUB", "MUL",
    "INC", "DEC", "CMP",
    "JMP", "JE", "JNE",
    "JL", "JG", "JLE", "JGE"
};

const unordered_set<string> conditionalJumps = {
    "JE", "JNE", "JL", "JG", "JLE", "JGE"
};

const unordered_set<string> unconditionalJumps = {
    "JMP"
};

string upper(const string& value) {
    string result = value;

    transform(
        result.begin(),
        result.end(),
        result.begin(),
        [](unsigned char c) {
            return static_cast<char>(toupper(c));
        }
    );

    return result;
}

} // namespace

bool Parser::isRegister(const Token& token) const {
    return token.type == TokenType::REGISTER;
}

bool Parser::isValue(const Token& token) const {
    return token.type == TokenType::REGISTER ||
           token.type == TokenType::NUMBER;
}

bool Parser::isLabel(const Token& token) const {
    return token.type == TokenType::LABEL &&
           !token.lexeme.empty() &&
           token.lexeme.back() != ':';
}

void Parser::addError(
    ParseResult& result,
    const string& message,
    int line,
    int column
) {
    result.errors.push_back({message, line, column});
}

void Parser::validateInstruction(
    const Instruction& instruction,
    ParseResult& result
) {
    const string& opcode = instruction.opcode;
    const auto& operands = instruction.operands;

    int expected = 0;

    if (opcode == "MOV" || opcode == "ADD" ||
        opcode == "SUB" || opcode == "MUL" ||
        opcode == "CMP") {
        expected = 2;
    }
    else if (opcode == "INC" || opcode == "DEC") {
        expected = 1;
    }
    else if (unconditionalJumps.count(opcode) ||
             conditionalJumps.count(opcode)) {
        expected = 1;
    }

    if (static_cast<int>(operands.size()) != expected) {
        int column = operands.empty()
            ? 1
            : operands.back().column;

        addError(
            result,
            opcode + " requires " +
            to_string(expected) + " operand(s), but received " +
            to_string(operands.size()),
            instruction.line,
            column
        );

        return;
    }

    if (opcode == "MOV") {
        if (!isRegister(operands[0])) {
            addError(
                result,
                "MOV destination must be a register",
                operands[0].line,
                operands[0].column
            );
        }

        if (!isValue(operands[1])) {
            addError(
                result,
                "Invalid MOV source operand",
                operands[1].line,
                operands[1].column
            );
        }
    }

    else if (opcode == "ADD" ||
             opcode == "SUB" ||
             opcode == "MUL") {

        if (!isRegister(operands[0])) {
            addError(
                result,
                opcode + " destination must be a register",
                operands[0].line,
                operands[0].column
            );
        }

        if (!isValue(operands[1])) {
            addError(
                result,
                "Invalid arithmetic source operand",
                operands[1].line,
                operands[1].column
            );
        }
    }

    else if (opcode == "INC" || opcode == "DEC") {
        if (!isRegister(operands[0])) {
            addError(
                result,
                opcode + " operand must be a register",
                operands[0].line,
                operands[0].column
            );
        }
    }

    else if (opcode == "CMP") {
        for (const Token& operand : operands) {
            if (!isValue(operand)) {
                addError(
                    result,
                    "CMP operands must be registers or numbers",
                    operand.line,
                    operand.column
                );
            }
        }
    }

    else if (unconditionalJumps.count(opcode) ||
             conditionalJumps.count(opcode)) {

        if (!isLabel(operands[0])) {
            addError(
                result,
                opcode + " target must be a label",
                operands[0].line,
                operands[0].column
            );
        }
    }
}

ParseResult Parser::parse(const vector<Token>& tokens) {
    ParseResult result;
    result.valid = false;

    unordered_map<string, pair<int, int>> definedLabels;
    vector<pair<string, Token>> jumpReferences;

    vector<vector<Token>> lines;

    // Group tokens by source line.
    for (const Token& token : tokens) {
        if (token.type == TokenType::INVALID) {
            addError(
                result,
                "Invalid token '" + token.lexeme + "'",
                token.line,
                token.column
            );

            continue;
        }

        if (lines.empty() || lines.back().front().line != token.line) {
            lines.push_back({});
        }

        lines.back().push_back(token);
    }

    // Parse individual source lines.
    for (const auto& lineTokens : lines) {
        if (lineTokens.empty()) {
            continue;
        }

        size_t index = 0;

        Instruction instruction{};
        instruction.line = lineTokens[0].line;

        // Optional label declaration.
        if (lineTokens[index].type == TokenType::LABEL &&
            !lineTokens[index].lexeme.empty() &&
            lineTokens[index].lexeme.back() == ':') {

            instruction.label =
                lineTokens[index].lexeme.substr(
                    0,
                    lineTokens[index].lexeme.size() - 1
                );

            string key = upper(instruction.label);

            if (definedLabels.count(key)) {
                addError(
                    result,
                    "Duplicate label: " + instruction.label,
                    lineTokens[index].line,
                    lineTokens[index].column
                );
            }
            else {
                definedLabels[key] = {
                    lineTokens[index].line,
                    lineTokens[index].column
                };
            }

            index++;
        }

        // Label-only line.
        if (index == lineTokens.size()) {
            Instruction labelInstruction{};
            labelInstruction.label = instruction.label;
            labelInstruction.line = instruction.line;

            result.instructions.push_back(labelInstruction);
            continue;
        }

        // An instruction must begin with an opcode.
        if (lineTokens[index].type != TokenType::INSTRUCTION) {
            addError(
                result,
                "Expected an instruction",
                lineTokens[index].line,
                lineTokens[index].column
            );

            continue;
        }

        instruction.opcode = upper(lineTokens[index].lexeme);

        if (!supportedInstructions.count(instruction.opcode)) {
            addError(
                result,
                "Unsupported instruction: " + instruction.opcode,
                lineTokens[index].line,
                lineTokens[index].column
            );

            continue;
        }

        index++;

        bool expectingOperand = true;
        bool malformed = false;

        while (index < lineTokens.size()) {
            const Token& token = lineTokens[index];

            if (expectingOperand) {
                if (token.type == TokenType::COMMA) {
                    addError(
                        result,
                        "Unexpected comma",
                        token.line,
                        token.column
                    );

                    malformed = true;
                    index++;
                    continue;
                }

                if (token.type == TokenType::INSTRUCTION) {
                    addError(
                        result,
                        "Missing operand or unexpected instruction",
                        token.line,
                        token.column
                    );

                    malformed = true;
                    index++;
                    continue;
                }

                instruction.operands.push_back(token);
                expectingOperand = false;
            }
            else {
                if (token.type != TokenType::COMMA) {
                    addError(
                        result,
                        "Expected comma between operands",
                        token.line,
                        token.column
                    );

                    malformed = true;
                    break;
                }

                expectingOperand = true;
            }

            index++;
        }

        if (expectingOperand && !instruction.operands.empty()) {
            addError(
                result,
                "Missing operand after comma",
                instruction.line,
                lineTokens.back().column
            );

            malformed = true;
        }

        if (malformed) {
            continue;
        }

        validateInstruction(instruction, result);

        // Collect jump references for later label validation.
        if ((unconditionalJumps.count(instruction.opcode) ||
             conditionalJumps.count(instruction.opcode)) &&
            instruction.operands.size() == 1 &&
            isLabel(instruction.operands[0])) {

            jumpReferences.push_back({
                upper(instruction.operands[0].lexeme),
                instruction.operands[0]
            });
        }

        result.instructions.push_back(instruction);
    }

    // Validate jump targets after all declarations are collected.
    for (const auto& reference : jumpReferences) {
        const string& label = reference.first;
        const Token& token = reference.second;

        if (!definedLabels.count(label)) {
            addError(
                result,
                "Undefined label: " + token.lexeme,
                token.line,
                token.column
            );
        }
    }

    result.valid = result.errors.empty();

    return result;
}
