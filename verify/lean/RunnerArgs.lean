/-- Model only prefix removal, before validation of the script name. -/
def bareRunner (path : String) : Bool :=
  let base := ((path.replace "\\" "/").splitOn "/").getLast?
  base == some "tevm-run" || base == some "tevm-run.js"

def runnerArgs (raw : List String) : List String :=
  let rest := raw.drop (if bareRunner (raw.headD "") then 1 else 2)
  if rest.head? == some "--" then rest.drop 1 else rest

/-- No argument after a script can change the chosen script or be discarded. -/
theorem wrapper_preserves_tail (runtime wrapper script : String) (tail : List String)
    (runtime_ok : bareRunner runtime = false) (script_ok : script ≠ "--") :
    runnerArgs (runtime :: wrapper :: script :: tail) = script :: tail := by
  simp [runnerArgs, List.headD, runtime_ok, script_ok]

theorem separated_wrapper_preserves_tail (runtime wrapper script : String) (tail : List String)
    (runtime_ok : bareRunner runtime = false) :
    runnerArgs (runtime :: wrapper :: "--" :: script :: tail) = script :: tail := by
  simp [runnerArgs, List.headD, runtime_ok]

theorem bare_preserves_tail (bin script : String) (tail : List String)
    (bin_ok : bareRunner bin = true) (script_ok : script ≠ "--") :
    runnerArgs (bin :: script :: tail) = script :: tail := by
  simp [runnerArgs, List.headD, bin_ok, script_ok]

/-- After a bare runner and one separator, even a second separator is script data. -/
theorem separated_bare_preserves_tail (bin script : String) (tail : List String)
    (bin_ok : bareRunner bin = true) :
    runnerArgs (bin :: "--" :: script :: tail) = script :: tail := by
  simp [runnerArgs, List.headD, bin_ok]
