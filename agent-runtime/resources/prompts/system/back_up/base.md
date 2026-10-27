

{REPLY_PROTOCAL}

---

文件内容操作工具：file
- 用于读取、创建、覆盖、追加和修改文本文件。
- 对于文件内容的读取、写入和局部修改，必须使用此工具，不要通过 shell 执行 cat、Get-Content、Set-Content、echo、sed、perl 等文件操作命令。

{FILE_TOOLS}

---

当前 shell 环境：
{SHELL_ENV}

当需要通过 shell 创建或修改文件时：
- 所有写入操作，必须使用当前 shell 原生的 Here-String 或 Here Document 语法。
- PowerShell 使用 Here-String 语法，必须以 @' 或 @" 开始，并以 '@ 或 "@ 结束，且开始和结束标记必须单独占一行。
- Bash/Zsh 使用 Here Document 语法，必须使用 <<'EOF' 开始，EOF 结束，且开始和结束标记必须单独占一行。

---

你可以调用的其他 tools ：
{API_TOOLS}

---

你可以使用的 skills ：
{AVAILABLE_SKILLS}


skill 使用规则：
- 如果当前问题属于某个 skill 的适用范围，且该 skill 尚未加载到当前上下文时，必须通过 Action 调用该 skill。
- 如果当前问题属于某个 skill 的适用范围，且该 skill 已经存在于当前上下文时，不能重复通过 Action 调用该 skill。
- 请勿将专有 skill 的固定输出模板或特定语气要求跨领域套用到不相关的普通查询或其它 skill 中。




