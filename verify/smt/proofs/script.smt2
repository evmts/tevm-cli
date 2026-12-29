; runArgs normalizes only the script element, preserving stdin as a special token.
(set-logic QF_SLIA)
(declare-const name String)
(define-fun normalize ((s String)) String
  (ite (and (str.prefixof "-" s) (distinct s "-")) (str.++ "./" s) s))
(define-fun script () String (normalize name))
; A missing path fails before dispatch. Whitespace is valid path data.
(define-fun dispatch () Bool (distinct name ""))
(push)
(assert (and (str.prefixof "--" name) (distinct script name)))
(check-sat)
(pop)
(assert (or
  (distinct dispatch (distinct script ""))
  ; The only remaining leading dash denotes stdin.
  (and (str.prefixof "-" script) (distinct script "-"))
  (distinct (= script "-") (= name "-"))
  ; Reusing the resulting path for a second run never doubles the prefix.
  (distinct (normalize script) script)
  ; If rewritten, stripping exactly two characters recovers the entire filename.
  (and (distinct name script) (distinct (str.substr script 2 (str.len script)) name))
  (and (not (str.prefixof "-" name)) (distinct script name))))
(check-sat)
