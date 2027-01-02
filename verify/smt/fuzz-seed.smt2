; Standalone root tooling model. Run z3 verify/smt/fuzz-seed.smt2 (sat, unsat).
; scripts/fuzz-options.test.mjs compares the real generator to this oracle.
(set-logic QF_BV)
(define-sort Word () (_ BitVec 32))
(define-sort Wide () (_ BitVec 64))
(define-fun increment () Word #x6d2b79f5)
(define-fun low ((x Wide)) Word ((_ extract 31 0) x))
(define-fun unsigned ((x Word)) Wide ((_ zero_extend 32) x))
(define-fun signed ((x Word)) Wide ((_ sign_extend 32) x))

; Model createSeededRng in scripts/fuzz-options.mjs. State addition fits
; exactly in a JS Number. >>> 0 then retains the low 32 bits.
(define-fun advance ((s Word)) Word (low (bvadd (unsigned s) (unsigned increment))))

; Math.imul returns a signed low word. Sign extend both operands of the
; Number addition before the following XOR coerces its result back to a word.
(define-fun first ((s Word)) Word
  (bvmul (bvxor s (bvlshr s (_ bv15 32))) (bvor #x00000001 s)))
(define-fun second ((t Word)) Word
  (let ((p (bvmul (bvxor t (bvlshr t (_ bv7 32))) (bvor #x0000003d t))))
    (bvxor (low (bvadd (signed t) (signed p))) t)))
(define-fun finish ((u Word)) Word
  (bvxor u (bvlshr u (_ bv14 32))))

; Direct indexing and unsigned products as in the BigInt oracle. A word
; times a word plus another word fits in 64 bits. The final normalization
; by 2^32 is exact in binary64, so compare the integer numerators.
(define-fun stateAt ((seed Word) (n Word)) Word
  (low (bvadd (unsigned seed) (bvmul (unsigned n) (unsigned increment)))))
(define-fun modulo ((x Wide)) Wide (bvurem x (_ bv4294967296 64)))
(define-fun firstWide ((x Wide)) Wide
  (modulo (bvmul (bvxor x (bvudiv x (_ bv32768 64))) (bvor x (_ bv1 64)))))
(define-fun secondWide ((a Wide)) Wide
  (let ((p (bvmul (bvxor a (bvudiv a (_ bv128 64))) (bvor a (_ bv61 64)))))
    (bvxor (modulo (bvadd a p)) a)))
(define-fun finishWide ((b Wide)) Wide
  (bvxor b (bvudiv b (_ bv16384 64))))

(declare-const seed Word)
(declare-const n Word)
(declare-const x Word)
; Witness a nontrivial wrap to the all-zero state.
(assert (and (= n #x00000001) (distinct seed #x00000000)
  (= (stateAt seed n) #x00000000) (= (finish (second (first (advance seed)))) #x00000000)))
(set-info :status sat)
(check-sat)
(reset-assertions)

; Base and induction step for any draw count modulo 2^32, including rollover.
; No nonzero offset in a cycle returns to the seed. This is a period claim
; about the internal state only. Distinct states may yield the same draw.
(assert (or
  (distinct (stateAt seed #x00000000) seed)
  (distinct (advance (stateAt seed n)) (stateAt seed (bvadd n #x00000001)))
  (and (distinct n #x00000000) (= (stateAt seed n) seed))
  ; Each stage agrees on every input word, including all intermediate results.
  (distinct (unsigned (first x)) (firstWide (unsigned x)))
  (distinct (unsigned (second x)) (secondWide (unsigned x)))
  (distinct (unsigned (finish x)) (finishWide (unsigned x)))))
(set-info :status unsat)
(check-sat)
