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

/-- A suffix without JSON flags preserves the mode selected by earlier arguments. -/
theorem unrelated_suffix (mode : Bool) (previous suffix : List String)
    (h : ∀ arg ∈ suffix, arg ≠ "--json" ∧ arg ≠ "--no-json" ∧ arg.startsWith "--json=" = false) :
    jsonMode mode (previous ++ suffix) = jsonMode mode previous := by
  unfold jsonMode
  rw [List.foldl_append]
  induction suffix with
  | nil => rfl
  | cons arg args ih =>
    obtain ⟨enable, disable, assign⟩ := h arg (by simp)
    have step : jsonStep (previous.foldl jsonStep mode) arg = previous.foldl jsonStep mode := by
      simp [jsonStep, enable, disable, assign]
    rw [List.foldl_cons, step]
    exact ih (fun a ha => h a (List.mem_cons_of_mem _ ha))
