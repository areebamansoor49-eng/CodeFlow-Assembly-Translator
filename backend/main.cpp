
#include "lexer.h"
#include "parser.h"
#include "tac_generator.h"
#include "high_level_generator.h"

#include <iostream>
#include <sstream>
#include <string>
#include <iomanip>

using namespace std;

// Safely escape strings for JSON output.
string jsonEscape(const string& value) {
    ostringstream output;

    for (unsigned char c : value) {
        switch (c) {
            case '"':  output << "\\\""; break;
            case '\\': output << "\\\\"; break;
            case '\b': output << "\\b"; break;
            case '\f': output << "\\f"; break;
            case '\n': output << "\\n"; break;
            case '\r': output << "\\r"; break;
            case '\t': output << "\\t"; break;

            default:
                if (c < 0x20) {
                    output << "\\u"
                           << hex << setw(4) << setfill('0')
                           << static_cast<int>(c)
                           << dec;
                } else {
                    output << static_cast<char>(c);
                }
        }
    }

    return output.str();
}

void printJsonString(const string& value) {
    cout << "\"" << jsonEscape(value) << "\"";
}

void printSyntaxErrors(const vector<SyntaxError>& errors) {
    cout << "[";

    for (size_t i = 0; i < errors.size(); i++) {
        if (i > 0) cout << ",";

        cout << "{";
        cout << "\"message\":";
        printJsonString(errors[i].message);

        cout << ",\"line\":" << errors[i].line;
        cout << ",\"column\":" << errors[i].column;
        cout << "}";
    }

    cout << "]";
}

void printTACErrors(const vector<TACError>& errors) {
    cout << "[";

    for (size_t i = 0; i < errors.size(); i++) {
        if (i > 0) cout << ",";

        cout << "{";
        cout << "\"message\":";
        printJsonString(errors[i].message);

        cout << ",\"line\":" << errors[i].line;
        cout << "}";
    }

    cout << "]";
}

int main() {
    try {
        // Read complete assembly program from standard input.
        ostringstream inputBuffer;
        inputBuffer << cin.rdbuf();

        string source = inputBuffer.str();

        // PHASE 1: LEXICAL ANALYSIS
        Lexer lexer;
        vector<Token> tokens = lexer.tokenize(source);

        // PHASE 2: SYNTAX ANALYSIS
        Parser parser;
        ParseResult parseResult = parser.parse(tokens);

        // PHASE 3: THREE ADDRESS CODE
        TACGenerator tacGenerator;
        TACResult tacResult{};

        if (parseResult.valid) {
            tacResult = tacGenerator.generate(parseResult);
        } else {
            tacResult.valid = false;
        }

        // PHASE 4: HIGH-LEVEL CODE GENERATION
        HighLevelGenerator highLevelGenerator;
        HighLevelResult highLevelResult{};

        if (parseResult.valid && tacResult.valid) {
            highLevelResult = highLevelGenerator.generate(tacResult);
        } else {
            highLevelResult.valid = false;
        }

        bool success =
            parseResult.valid &&
            tacResult.valid &&
            highLevelResult.valid;

        // Generate formatted TAC statements.
        vector<string> formattedTAC;

        if (tacResult.valid) {
            formattedTAC = tacGenerator.getFormattedTAC(tacResult);
        }

        // Return one JSON response for the Node.js server.
        cout << "{";

        cout << "\"success\":"
             << (success ? "true" : "false");

        // TOKENS
        cout << ",\"tokens\":[";

        for (size_t i = 0; i < tokens.size(); i++) {
            if (i > 0) cout << ",";

            cout << "{";

            cout << "\"type\":";
            printJsonString(tokenTypeToString(tokens[i].type));

            cout << ",\"lexeme\":";
            printJsonString(tokens[i].lexeme);

            cout << ",\"line\":" << tokens[i].line;
            cout << ",\"column\":" << tokens[i].column;

            cout << "}";
        }

        cout << "]";

        // SYNTAX RESULT
        cout << ",\"syntax\":{";

        cout << "\"valid\":"
             << (parseResult.valid ? "true" : "false");

        cout << ",\"instructionCount\":"
             << parseResult.instructions.size();

        cout << ",\"errors\":";
        printSyntaxErrors(parseResult.errors);

        cout << "}";

        // TAC RESULT
        cout << ",\"tac\":{";

        cout << "\"valid\":"
             << (tacResult.valid ? "true" : "false");

        cout << ",\"quadruples\":[";

        for (size_t i = 0; i < tacResult.quadruples.size(); i++) {
            if (i > 0) cout << ",";

            const Quadruple& q = tacResult.quadruples[i];

            cout << "{";

            cout << "\"op\":";
            printJsonString(q.op);

            cout << ",\"arg1\":";
            printJsonString(q.arg1);

            cout << ",\"arg2\":";
            printJsonString(q.arg2);

            cout << ",\"result\":";
            printJsonString(q.result);

            cout << ",\"line\":" << q.line;

            cout << ",\"formatted\":";

            if (i < formattedTAC.size()) {
                printJsonString(formattedTAC[i]);
            } else {
                printJsonString(tacGenerator.formatQuadruple(q));
            }

            cout << "}";
        }

        cout << "]";

        cout << ",\"errors\":";
        printTACErrors(tacResult.errors);

        cout << "}";

        // HIGH-LEVEL OUTPUT
        cout << ",\"output\":{";

        cout << "\"valid\":"
             << (highLevelResult.valid ? "true" : "false");

        cout << ",\"code\":[";

        for (size_t i = 0; i < highLevelResult.code.size(); i++) {
            if (i > 0) cout << ",";

            printJsonString(highLevelResult.code[i]);
        }

        cout << "]";

        cout << "}";

        cout << "}" << endl;

        return 0;
    }
    catch (const exception& error) {
        cout << "{";
        cout << "\"success\":false,";
        cout << "\"error\":";
        printJsonString(error.what());
        cout << "}" << endl;

        return 1;
    }
}
