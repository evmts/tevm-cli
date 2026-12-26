import JsonMode
import RunnerArgs
import Lean

def main (args : List String) : IO Unit := do
  let input ← IO.getStdin
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let .ok json := Lean.Json.parse line | throw (IO.userError "invalid JSON")
    if args == ["--runner"] then
      let .ok raw := (Lean.fromJson? json : Except String (List String))
        | throw (IO.userError "expected a runner argument vector")
      IO.println (Lean.toJson (runnerArgs raw)).compress
      continue
    let .ok (initial, args) := (Lean.fromJson? json : Except String (Bool × List String))
      | throw (IO.userError "expected [mode, arguments]")
    IO.println (jsonMode initial args)
