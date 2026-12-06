def jsonStep (mode : Bool) (arg : String) : Bool :=
  if arg == "--json" then true
  else if arg == "--no-json" then false
  else if arg.startsWith "--json=" then arg != "--json=false"
  else mode

def jsonMode (mode : Bool) (args : List String) := args.foldl jsonStep mode

theorem last_enable (mode : Bool) (previous : List String) :
    jsonMode mode (previous ++ ["--json"]) = true := by
  simp [jsonMode, List.foldl_append, jsonStep]

theorem last_disable (mode : Bool) (previous : List String) :
    jsonMode mode (previous ++ ["--json=false"]) = false := by
  simp [jsonMode, List.foldl_append, jsonStep]
