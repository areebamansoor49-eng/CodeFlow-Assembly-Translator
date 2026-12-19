#include <emscripten.h>
#include <sstream>
#include <string>

#define main codeflow_cli_main
#include "main.cpp"
#undef main

extern "C" {
EMSCRIPTEN_KEEPALIVE
const char* translateAssembly(const char* source) {
    static std::string output;

    std::istringstream input(source ? source : "");
    std::ostringstream result;

    std::streambuf* oldInput = std::cin.rdbuf(input.rdbuf());
    std::streambuf* oldOutput = std::cout.rdbuf(result.rdbuf());

    std::cin.clear();
    std::cout.clear();

    codeflow_cli_main();

    std::cin.rdbuf(oldInput);
    std::cout.rdbuf(oldOutput);

    output = result.str();
    return output.c_str();
}
}
