# Implementing a custom scripting language in Godot: findings from Orchestrator and Lua GDExtension

Nov 29, 2026

## Summary

Godot 4 lets a GDExtension add a scripting language by subclassing `ScriptLanguageExtension` and `ScriptExtension`, supplying a script-instance callback table, and registering a resource loader and saver. Orchestrator's full source confirms how each piece is wired.

The main recommendation for Wiret: because it is text-first, it should follow Lua GDExtension's editing route and use Godot's built-in script editor, not Orchestrator's custom graph editor.

One upload was incomplete. The Lua GDExtension folder holds only the `addons/` directory, with no C++ source, so the Lua findings rest on web copies of three of its files.

## The four pieces you implement

A Godot scripting language is four cooperating parts, and both projects implement all four.

| Piece | Role | How the projects use it |
| --- | --- | --- |
| `ScriptLanguageExtension` (one singleton) | Describes the language: name, file extension, templates, validation, debugger and profiler hooks | Both create one instance and pass it to `Engine.register_script_language` |
| `ScriptExtension` (one per file) | A Resource holding the parsed or compiled class: methods, properties, signals, base type | Lua runs the chunk and reads the table it returns; Orchestrator compiles a graph to bytecode |
| Script instance (one per object) | Routes `set`, `get`, `call` and `notification` from the engine into the runtime | A C struct of callbacks, `GDExtensionScriptInstanceInfo3`, wrapped with `script_instance_create3` |
| `ResourceFormatLoader` and `ResourceFormatSaver` | Turn files into script resources and back | Easy to miss: a Janet port failed with "Could not create script in filesystem" until both were added ([forum thread](https://forum.godotengine.org/t/could-not-create-script-from-my-custom-scripting-language-it-said-file-always-in-filesystem/128305)) |

## How Lua GDExtension does it

Lua GDExtension wraps an existing interpreter and shows how small a working first version can be. The sections after this one describe Orchestrator.

- **Stubs:** debugging, profiling, code completion and reload are all still stubs in its language class.
- **Init and shutdown:** `_init` creates the Lua state and registers its script types. `_finish` forces a full garbage collection first, because dead instances still reference the state.
- **Validation:** `_validate` compiles the source and pulls a line number out of the error message.
- **Class metadata:** a script must return a table. The script resource reads class name, base class, tool flag, methods, properties and signals from it.
- **Property lookup:** a `set` falls through a Lua `_set` method, the script property's setter, the native class property, then raw storage.
- **Placeholders:** created only in debug builds, through the engine's `placeholder_script_instance_create`.
- **Inheritance:** `_get_base_script` returns null, so there is no script-to-script inheritance.
- **Source text:** scripts are plain `.lua` text, so Godot's built-in script editor handles them.

## What the uploads contain

| Repository | State | What it supports |
| --- | --- | --- |
| Orchestrator | Complete: v2.6.0 dev2, targeting Godot 4.7 | Every finding below |
| Lua GDExtension | Addon folder only: manifest, a REPL editor plugin and Lua type definitions | Nothing new; its C++ notes come from web copies of the language, script and instance files |
| Godot docs | Complete | Class reference pages only; there is no tutorial on this topic |

The class reference marks 32 of 37 `ScriptExtension` virtuals and 55 of 60 `ScriptLanguageExtension` virtuals as required. Even a minimal language must stub about 90 methods.

## Registration order

Orchestrator spreads registration across four initialization levels, in this order:

1. **Core:** loads its database of engine API metadata.
2. **Servers:** registers the classes and creates the language singleton.
3. **Scene:** calls `Engine.register_script_language`, then adds the resource loaders and savers.
4. **Editor:** registers the editor plugin, debugger and export plugin.

Teardown runs in reverse. The language is unregistered at the Scene level, before the singleton is destroyed at the Servers level.

## Loaders and savers

Orchestrator registers a separate `ResourceFormatLoader` and `ResourceFormatSaver` for each of its two file formats.

- **Formats:** `.torch` is the text format and `.os` is the binary format.
- **Loader duties beyond `_load`:** resource type, UID, dependencies, dependency renames and script class name.
- **Loading:** `_load` goes through a script cache, so each path resolves to one script object.
- **Saving:** a save triggers a soft reload of the script.

## Script and instance

The script resource holds the compiled class, and each object it is attached to gets a lightweight instance that points back to it.

- **Instance creation:** `_instance_create` checks that the object's class matches the script's native base. It then builds the instance, attaches it with `object_set_script_instance`, and runs the implicit constructor and `_init`.
- **Callbacks:** the instance is a `GDExtensionScriptInstanceInfo3` table, the same struct Lua GDExtension uses, with 24 callbacks filled in.
- **Placeholders:** Orchestrator writes its own placeholder class with its own callback table. Lua uses the engine's built-in placeholder, which is much less code.
- **Dispatch:** `call` looks the method up in a per-script map of compiled functions, walking up base scripts. `notification` runs at every inheritance level.
- **Editor guard:** `_can_instantiate` returns false in the editor unless the script is a tool script.

## Compiler and VM

Orchestrator's back end is a port of GDScript's: the AST node types and the opcode set match GDScript's, and the VM uses the same computed-goto dispatch. The parser, analyzer, compiler and VM total about 21,000 lines.

`_reload` runs the pipeline in this order:

1. Load the graph from the text or binary file.
2. Build the AST from the graph.
3. Analyze the AST.
4. Compile to bytecode.
5. Generate documentation.

- **Graph-specific work:** a function analyzer recovers loops, branches and merge points from the graph before the AST is built.
- **API gaps:** some engine internals are not reachable from an extension. One opcode falls back to building and evaluating an `Expression` because the unvalidated utility-function call is not exposed.
- **Vendored engine code:** the engine is a git submodule, and parts of its internals are re-implemented under `src/core/godot`.

Orchestrator did not start this way. Per its [changelog](https://github.com/CraterCrash/godot-orchestrator/blob/main/CHANGELOG.md), the bytecode VM arrived in 2.4; earlier versions executed the node graph directly, one node instance at a time.

## Editor integration

Orchestrator bypasses Godot's script text editor entirely and supplies its own.

- **Own editor:** `_overrides_external_editor` returns true, and an `EditorPlugin` claims `OScript` objects for its own main-screen graph editor.
- **No source text:** `_has_source_code` returns false and `_set_source_code` is empty. A comment there notes that the engine's reload path assumes string source.
- **Export:** the export plugin can convert `.torch` to `.os`, but that conversion is currently switched off.

## What changes for Wiret

Wiret can reuse Orchestrator's registration and instance patterns but should not copy its compiler or its editor.

- **Editing:** because Wiret is text-first, take Lua's route. Return real source from `_get_source_code` and Godot's built-in script editor works at once. A graph editor can come later as a separate plugin.
- **Compiler:** Orchestrator's size comes from adopting GDScript's semantics wholesale. Wiret's existing bytecode and VM design can stay, ported to native code, with Variant conversion at the `extern func` boundary.
- **Control flow:** Wiret's `flow` block rules were not read for this review. If they are already structured, Wiret avoids the function-analyzer step entirely.
- **Debugger:** Godot's debugger API speaks in line numbers, and Orchestrator's parse-error calls pass a node ID in that slot. Wiret could use either real text lines or node IDs.
- **Placeholders:** start with the engine's built-in placeholder, as Lua does.

## Suggested build order

Wiret's pipeline (graph editor, `.wiret`, `.wbc`, VM) maps onto the four pieces, and the extension can be built in this order:

1. Language singleton plus loader and saver, so `.wiret` files appear in the editor.
2. Script resource that parses and compiles on `_reload` and reports methods and properties.
3. Script instance with `call`, `get` and `set`, dispatching into the VM.
4. Host bridge: `extern func` declarations resolved to Godot class and Variant calls.
5. Placeholders, then reload, then debugger.

The prototype's parser, compiler and VM would first need a native port, in C++ with godot-cpp or in Rust, whose bindings expose the same script-instance API.

## Risks

- **Version coupling:** [Orchestrator](https://github.com/CraterCrash/godot-orchestrator) keeps a separate release branch per Godot minor version and warns that a mismatched build can crash.
- **Thin documentation:** the class reference for `ScriptLanguageExtension` has no description, so the engine's GDScript module and these two repositories are the working reference.
- **Shutdown order:** instances that outlive the runtime leak or crash. Lua collects garbage before teardown, and Orchestrator detaches instances in three passes in `_finish`.
- **Engine API gaps:** an extension cannot reach everything a built-in language can, which is why Orchestrator vendors and re-implements engine internals.

## Files to read first in Orchestrator

| File | What it shows |
| --- | --- |
| `src/api/extension_interface.cpp` | Entry point and the four initialization levels |
| `src/script/register_script_types.cpp` | Class registration, language singleton, loader and saver setup |
| `src/script/script.cpp` | Instance creation, placeholders and the `_reload` pipeline |
| `src/script/script_instance.cpp` | The callback table and `set`, `get`, `call`, `notification` |
| `src/script/serialization/text/resource_loader_text.cpp` | A complete text-format loader |

## Open items

- Lua GDExtension's entry point and its loader and saver are still unverified, because the upload lacked its `src/` folder.
- Wiret's `flow` block rules have not been checked against the control-flow question above.
- The Wiret prototype's parser, compiler and VM appear to be Python and would need a native port; this was read from the repository page, not the code.

## Sources

- Uploaded Orchestrator repository (v2.6.0 dev2) and uploaded Godot docs class reference.
- Lua GDExtension web copies: [LuaScriptLanguage.cpp](https://raw.githubusercontent.com/gilzoide/lua-gdextension/main/src/script-language/LuaScriptLanguage.cpp), [LuaScript.cpp](https://raw.githubusercontent.com/gilzoide/lua-gdextension/main/src/script-language/LuaScript.cpp), [LuaScriptInstance.cpp](https://raw.githubusercontent.com/gilzoide/lua-gdextension/main/src/script-language/LuaScriptInstance.cpp), and the [repository page](https://github.com/gilzoide/lua-gdextension).
- [Orchestrator repository page](https://github.com/CraterCrash/godot-orchestrator) and [changelog](https://github.com/CraterCrash/godot-orchestrator/blob/main/CHANGELOG.md).
- [Godot forum thread on the missing loader and saver](https://forum.godotengine.org/t/could-not-create-script-from-my-custom-scripting-language-it-said-file-always-in-filesystem/128305).
- [Wiret repository page](https://github.com/lcosti20/wiret).
