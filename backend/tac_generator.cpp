#include "tac_generator.h"

#include <algorithm>
#include <cctype>

std::string TACGenerator::normalize(const std::string& value) const {
    std::string result = value;

    std::transform(
        result.begin(),
        result.end(),
        result.begin(),
        [](unsigned char c) {
            return static_cast<char>(std::tolower(c));
        }
    );

    return result;
}

bool TACGenerator::isConditionalJump(const std::string& opcode) const {
    return opcode == "JE"  ||
           opcode == "JNE" ||
           opcode == "JL"  ||
           opcode == "JG"  ||
           opcode == "JLE" ||
           opcode == "JGE";
}

std::string TACGenerator::getConditionOperator(
    const std::string& opcode
) const {
    if (opcode == "JE")  return "==";
    if (opcode == "JNE") return "!=";
    if (opcode == "JL")  return "<";
    if (opcode == "JG")  return ">";
    if (opcode == "JLE") return "<=";
    if (opcode == "JGE") return ">=";

    return "";
}

void TACGenerator::addQuadruple(
    TACResult& result,
    const std::string& op,
    const std::string& arg1,
    const std::string& arg2,
    const std::string& destination,
    int line
) {
    result.quadruples.push_back({
        op,
        arg1,
        arg2,
        destination,
        line
    });
}

TACResult TACGenerator::generate(const ParseResult& parseResult) {
    TACResult result;
    result.valid = false;

    if (!parseResult.valid) {
        result.errors.push_back({
            "Cannot generate TAC because the input contains syntax errors.",
            0
        });

        return result;
    }

    bool hasPendingCompare = false;
    std::string compareLeft;
    std::string compareRight;
    int compareLine = 0;

    for (const Instruction& instruction : parseResult.instructions) {

        // Preserve labels in the TAC.
        if (!instruction.label.empty()) {
            addQuadruple(
                result,
                "label",
                "",
                "",
                normalize(instruction.label),
                instruction.line
            );
        }

        // Label-only line.
        if (instruction.opcode.empty()) {
            continue;
        }

        const std::string& opcode = instruction.opcode;

        // CMP is held until a conditional jump is encountered.
        if (opcode == "CMP") {
            if (hasPendingCompare) {
                addQuadruple(
                    result,
                    "cmp",
                    compareLeft,
                    compareRight,
                    "",
                    compareLine
                );
            }

            compareLeft = normalize(instruction.operands[0].lexeme);
            compareRight = normalize(instruction.operands[1].lexeme);
            compareLine = instruction.line;
            hasPendingCompare = true;

            continue;
        }

        // Conditional jump: combine it with the pending CMP.
        if (isConditionalJump(opcode)) {
            if (!hasPendingCompare) {
                result.errors.push_back({
                    opcode + " requires a preceding CMP instruction.",
                    instruction.line
                });

                continue;
            }

            std::string condition = getConditionOperator(opcode);
            std::string target = normalize(
                instruction.operands[0].lexeme
            );

            addQuadruple(
                result,
                "if" + condition,
                compareLeft,
                compareRight,
                target,
                instruction.line
            );

            hasPendingCompare = false;
            continue;
        }

        // An intervening instruction means CMP was not paired
        // with a conditional jump.
        if (hasPendingCompare) {
            addQuadruple(
                result,
                "cmp",
                compareLeft,
                compareRight,
                "",
                compareLine
            );

            hasPendingCompare = false;
        }

        // MOV destination, source
        if (opcode == "MOV") {
            std::string destination =
                normalize(instruction.operands[0].lexeme);

            std::string source =
                normalize(instruction.operands[1].lexeme);

            addQuadruple(
                result,
                "=",
                source,
                "",
                destination,
                instruction.line
            );
        }

        // ADD, SUB, MUL destination, source
        else if (opcode == "ADD" ||
                 opcode == "SUB" ||
                 opcode == "MUL") {

            std::string destination =
                normalize(instruction.operands[0].lexeme);

            std::string source =
                normalize(instruction.operands[1].lexeme);

            std::string operation;

            if (opcode == "ADD") operation = "+";
            if (opcode == "SUB") operation = "-";
            if (opcode == "MUL") operation = "*";

            addQuadruple(
                result,
                operation,
                destination,
                source,
                destination,
                instruction.line
            );
        }

        // INC destination
        else if (opcode == "INC") {
            std::string destination =
                normalize(instruction.operands[0].lexeme);

            addQuadruple(
                result,
                "+",
                destination,
                "1",
                destination,
                instruction.line
            );
        }

        // DEC destination
        else if (opcode == "DEC") {
            std::string destination =
                normalize(instruction.operands[0].lexeme);

            addQuadruple(
                result,
                "-",
                destination,
                "1",
                destination,
                instruction.line
            );
        }

        // Unconditional jump
        else if (opcode == "JMP") {
            std::string target =
                normalize(instruction.operands[0].lexeme);

            addQuadruple(
                result,
                "goto",
                "",
                "",
                target,
                instruction.line
            );
        }
    }

    // Preserve a CMP that was not followed by a conditional jump.
    if (hasPendingCompare) {
        addQuadruple(
            result,
            "cmp",
            compareLeft,
            compareRight,
            "",
            compareLine
        );
    }

    result.valid = result.errors.empty();

    return result;
}

std::string TACGenerator::formatQuadruple(const Quadruple& q) const {

    if (q.op == "label") {
        return q.result + ":";
    }

    if (q.op == "=") {
        return q.result + " = " + q.arg1;
    }

    if (q.op == "+" || q.op == "-" || q.op == "*") {
        return q.result + " = " +
               q.arg1 + " " + q.op + " " + q.arg2;
    }

    if (q.op == "goto") {
        return "goto " + q.result;
    }

    if (q.op.rfind("if", 0) == 0) {
        std::string condition = q.op.substr(2);

        return "if " + q.arg1 + " " +
               condition + " " + q.arg2 +
               " goto " + q.result;
    }

    if (q.op == "cmp") {
        return "cmp " + q.arg1 + ", " + q.arg2;
    }

    return q.op + " " + q.arg1 + " " +
           q.arg2 + " " + q.result;
}

std::vector<std::string> TACGenerator::getFormattedTAC(
    const TACResult& result
) const {
    std::vector<std::string> formatted;

    for (const Quadruple& q : result.quadruples) {
        formatted.push_back(formatQuadruple(q));
    }

    return formatted;
}