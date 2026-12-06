import JsonMode
import Lean

def main : IO Unit := do
  let input ← IO.getStdin
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let .ok json := Lean.Json.parse line | throw (IO.userError "invalid JSON")
    let .ok (initial, args) := (Lean.fromJson? json : Except String (Bool × List String))
      | throw (IO.userError "expected [mode, arguments]")
    IO.println (jsonMode initial args)
