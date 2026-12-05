#include "high_level_generator.h"

#include <algorithm>
#include <cctype>

std::string HighLevelGenerator::indent(int level) const {
    return std::string(level * 4, ' ');
}

std::string HighLevelGenerator::invertCondition(
    const std::string& condition
) const {
    if (condition == "==") return "!=";
    if (condition == "!=") return "==";
    if (condition == "<")  return ">=";
    if (condition == ">")  return "<=";
    if (condition == "<=") return ">";
    if (condition == ">=") return "<";

    return condition;
}

std::string HighLevelGenerator::formatStatement(
    const Quadruple& q
) const {

    if (q.op == "=") {
        return q.result + " = " + q.arg1 + ";";
    }

    if (q.op == "+" || q.op == "-" || q.op == "*") {
        return q.result + " = " +
               q.arg1 + " " + q.op + " " +
               q.arg2 + ";";
    }

    if (q.op == "goto") {
        return "goto " + q.result + ";";
    }

    if (q.op == "cmp") {
        return "// comparison: " + q.arg1 + ", " + q.arg2;
    }

    return "// unsupported TAC instruction: " + q.op;
}

int HighLevelGenerator::findLabel(
    const std::vector<Quadruple>& quadruples,
    const std::string& label,
    int start
) const {

    for (int i = start; i < static_cast<int>(quadruples.size()); i++) {
        if (quadruples[i].op == "label" &&
            quadruples[i].result == label) {
            return i;
        }
    }

    return -1;
}

HighLevelResult HighLevelGenerator::generate(
    const TACResult& tacResult
) {
    HighLevelResult result;
    result.valid = false;

    if (!tacResult.valid) {
        result.code.push_back(
            "// Cannot generate high-level code: invalid TAC."
        );
        return result;
    }

    const std::vector<Quadruple>& q = tacResult.quadruples;

    int i = 0;
    int total = static_cast<int>(q.size());

    while (i < total) {

        // ----------------------------------------
        // PATTERN 1: WHILE LOOP
        // label:
        // if condition goto EXIT
        // body
        // goto label
        // EXIT:
        // ----------------------------------------

        if (i + 1 < total &&
            q[i].op == "label" &&
            q[i + 1].op.rfind("if", 0) == 0) {

            std::string loopLabel = q[i].result;
            std::string exitLabel = q[i + 1].result;

            int exitIndex = findLabel(q, exitLabel, i + 2);
            int backJumpIndex = -1;

            if (exitIndex != -1) {
                for (int j = i + 2; j < exitIndex; j++) {
                    if (q[j].op == "goto" &&
                        q[j].result == loopLabel) {
                        backJumpIndex = j;
                    }
                }
            }

            if (backJumpIndex != -1 &&
                backJumpIndex + 1 == exitIndex) {

                std::string condition = q[i + 1].op.substr(2);
                condition = invertCondition(condition);

                result.code.push_back(
                    "while (" + q[i + 1].arg1 + " " +
                    condition + " " + q[i + 1].arg2 + ") {"
                );

                for (int j = i + 2; j < backJumpIndex; j++) {
                    result.code.push_back(
                        indent(1) + formatStatement(q[j])
                    );
                }

                result.code.push_back("}");

                i = exitIndex + 1;
                continue;
            }
        }

        // ----------------------------------------
        // PATTERN 2: IF / ELSE
        //
        // if condition goto ELSE
        // THEN BODY
        // goto END
        // ELSE:
        // ELSE BODY
        // END:
        // ----------------------------------------

        if (q[i].op.rfind("if", 0) == 0) {

            std::string elseLabel = q[i].result;
            int elseIndex = findLabel(q, elseLabel, i + 1);

            if (elseIndex != -1) {

                int endJumpIndex = -1;
                int endIndex = -1;

                for (int j = i + 1; j < elseIndex; j++) {

                    if (q[j].op == "goto") {
                        int possibleEnd = findLabel(
                            q,
                            q[j].result,
                            elseIndex + 1
                        );

                        if (possibleEnd != -1) {
                            endJumpIndex = j;
                            endIndex = possibleEnd;
                            break;
                        }
                    }
                }

                std::string condition =
                    invertCondition(q[i].op.substr(2));

                result.code.push_back(
                    "if (" + q[i].arg1 + " " +
                    condition + " " + q[i].arg2 + ") {"
                );

                int thenEnd = (endJumpIndex != -1)
                    ? endJumpIndex
                    : elseIndex;

                for (int j = i + 1; j < thenEnd; j++) {
                    result.code.push_back(
                        indent(1) + formatStatement(q[j])
                    );
                }

                if (endJumpIndex != -1) {

                    result.code.push_back("} else {");

                    for (int j = elseIndex + 1; j < endIndex; j++) {
                        result.code.push_back(
                            indent(1) + formatStatement(q[j])
                        );
                    }

                    result.code.push_back("}");

                    i = endIndex + 1;
                }
                else {
                    result.code.push_back("}");
                    i = elseIndex + 1;
                }

                continue;
            }
        }

        // ----------------------------------------
        // PATTERN 3: FALLBACK
        // Keep unrecognized jumps and statements.
        // ----------------------------------------

        if (q[i].op == "label") {
            result.code.push_back(q[i].result + ":");
        }
        else if (q[i].op.rfind("if", 0) == 0) {

            std::string condition = q[i].op.substr(2);

            result.code.push_back(
                "if (" + q[i].arg1 + " " +
                condition + " " + q[i].arg2 +
                ") goto " + q[i].result + ";"
            );
        }
        else {
            result.code.push_back(formatStatement(q[i]));
        }

        i++;
    }

    result.valid = true;
    return result;
}