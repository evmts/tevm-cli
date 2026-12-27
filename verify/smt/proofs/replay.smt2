; SessionClient replay after successful decimal parsing. A mine request is
; permitted only for a positive delta representable as a JS safe integer.
(set-logic QF_LIA)
(declare-const current Int)
(declare-const target Int)
(declare-const shift Int)
(assert (and (>= current 0) (>= target 0) (>= shift 0)))
(define-fun maxSafe () Int 9007199254740991)
(define-fun reject ((c Int) (t Int)) Bool (or (< t c) (> (- t c) maxSafe)))
(define-fun blocks ((c Int) (t Int)) Int
  (ite (or (reject c t) (= t c)) 0 (- t c)))
(define-fun count () Int (blocks current target))
(push)
(assert (and (> current maxSafe) (= count maxSafe)))
(check-sat)
(pop)
(assert (or
  (< count 0)
  (> count maxSafe)
  ; On success the number of empty blocks exactly reconstructs the saved height.
  (and (not (reject current target)) (distinct (+ current count) target))
  ; Reject only heights that no single legal replay (including a no-op) can reach.
  (and (reject current target) (<= current target) (<= target (+ current maxSafe)))
  ; Translating the fork and saved block equally cannot affect the replay.
  (distinct count (blocks (+ current shift) (+ target shift)))
  (distinct (reject current target) (reject (+ current shift) (+ target shift)))))
(check-sat)
