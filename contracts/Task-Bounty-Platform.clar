(define-constant contract-owner tx-sender)

(define-constant err-owner-only (err u100))
(define-constant err-not-found (err u101))
(define-constant err-already-exists (err u102))
(define-constant err-invalid-amount (err u103))
(define-constant err-task-not-open (err u104))
(define-constant err-unauthorized (err u105))
(define-constant err-insufficient-balance (err u106))
(define-constant err-task-expired (err u107))
(define-constant err-already-submitted (err u108))
(define-constant err-submission-not-found (err u109))
(define-constant err-cannot-submit-own-task (err u110))
(define-constant err-invalid-category (err u111))
(define-constant err-dispute-window-expired (err u400))
(define-constant err-dispute-already-exists (err u401))
(define-constant err-dispute-not-found (err u402))
(define-constant err-invalid-disputer (err u403))
(define-constant err-dispute-already-resolved (err u404))
(define-constant err-not-arbitrator (err u405))
(define-constant err-disputes-disabled (err u406))
(define-constant err-insufficient-arbitration-fee (err u407))

(define-data-var next-task-id uint u1)
(define-data-var next-submission-id uint u1)
(define-data-var platform-fee-percentage uint u250)
(define-data-var dispute-window uint u144) ;; ~24 hours in blocks
(define-data-var arbitration-fee uint u1000000) ;; 1 STX in micro-STX
(define-data-var dispute-enabled bool true)

(define-map tasks
    { task-id: uint }
    {
        creator: principal,
        title: (string-ascii 100),
        description: (string-ascii 500),
        bounty: uint,
        deadline: uint,
        status: (string-ascii 20),
        winner: (optional principal),
        created-at: uint,
        category: uint,
    }
)

(define-map submissions
    { submission-id: uint }
    {
        task-id: uint,
        submitter: principal,
        content: (string-ascii 500),
        submitted-at: uint,
        status: (string-ascii 20),
    }
)

(define-map task-submissions
    {
        task-id: uint,
        submitter: principal,
    }
    { submission-id: uint }
)

(define-map user-task-count
    { user: principal }
    { count: uint }
)

(define-map user-submission-count
    { user: principal }
    { count: uint }
)

(define-map category-names
    { category-id: uint }
    { name: (string-ascii 50) }
)

(define-map tasks-by-category
    { category: uint }
    { task-ids: (list 1000 uint) }
)

(define-map user-reputation
    { user: principal }
    {
        score: uint,
        total-completed: uint,
        total-rejected: uint,
        total-earned: uint,
        success-rate: uint,
    }
)

(define-map user-performance-history
    {
        user: principal,
        task-id: uint,
    }
    {
        outcome: (string-ascii 20),
        bounty-amount: uint,
        completion-time: uint,
    }
)

;; Dispute resolution maps
(define-map task-disputes
    { task-id: uint }
    {
        disputer: principal,
        reason: (string-utf8 500),
        raised-at: uint,
        status: (string-ascii 20),
        arbitrator: (optional principal),
        resolution: (optional (string-utf8 500))
    }
)

(define-map arbitrator-stats
    { arbitrator: principal }
    {
        total-resolved: uint,
        disputes-upheld: uint,
        disputes-rejected: uint
    }
)

(define-map authorized-arbitrators
    { arbitrator: principal }
    { authorized: bool }
)

(define-read-only (get-task (task-id uint))
    (map-get? tasks { task-id: task-id })
)

(define-read-only (get-submission (submission-id uint))
    (map-get? submissions { submission-id: submission-id })
)

(define-read-only (get-user-submission-for-task
        (task-id uint)
        (user principal)
    )
    (match (map-get? task-submissions {
        task-id: task-id,
        submitter: user,
    })
        submission-info (map-get? submissions { submission-id: (get submission-id submission-info) })
        none
    )
)

(define-read-only (get-next-task-id)
    (var-get next-task-id)
)

(define-read-only (get-next-submission-id)
    (var-get next-submission-id)
)

(define-read-only (get-platform-fee-percentage)
    (var-get platform-fee-percentage)
)

(define-read-only (get-user-task-count (user principal))
    (default-to u0 (get count (map-get? user-task-count { user: user })))
)

(define-read-only (get-user-submission-count (user principal))
    (default-to u0 (get count (map-get? user-submission-count { user: user })))
)

(define-read-only (get-category-name (category-id uint))
    (map-get? category-names { category-id: category-id })
)

(define-read-only (get-tasks-by-category (category uint))
    (default-to (list)
        (get task-ids (map-get? tasks-by-category { category: category }))
    )
)

(define-read-only (is-valid-category (category-id uint))
    (is-some (get-category-name category-id))
)

(define-read-only (calculate-platform-fee (amount uint))
    (/ (* amount (var-get platform-fee-percentage)) u10000)
)

(define-read-only (calculate-creator-amount (amount uint))
    (- amount (calculate-platform-fee amount))
)

(define-read-only (is-task-expired (task-id uint))
    (match (get-task task-id)
        task-data (>= burn-block-height (get deadline task-data))
        false
    )
)

(define-read-only (get-user-reputation (user principal))
    (default-to {
        score: u0,
        total-completed: u0,
        total-rejected: u0,
        total-earned: u0,
        success-rate: u0,
    }
        (map-get? user-reputation { user: user })
    )
)

(define-read-only (get-user-performance-history
        (user principal)
        (task-id uint)
    )
    (map-get? user-performance-history {
        user: user,
        task-id: task-id,
    })
)

(define-read-only (calculate-reputation-score
        (total-completed uint)
        (total-rejected uint)
        (total-earned uint)
    )
    (let (
            (base-score (* total-completed u100))
            (penalty (* total-rejected u50))
            (bonus (/ total-earned u1000000))
        )
        (if (> base-score penalty)
            (+ (- base-score penalty) bonus)
            u0
        )
    )
)

(define-read-only (calculate-success-rate
        (total-completed uint)
        (total-rejected uint)
    )
    (let ((total-submissions (+ total-completed total-rejected)))
        (if (> total-submissions u0)
            (/ (* total-completed u10000) total-submissions)
            u0
        )
    )
)

(define-public (create-task
        (title (string-ascii 100))
        (description (string-ascii 500))
        (deadline uint)
        (category uint)
    )
    (let (
            (task-id (var-get next-task-id))
            (bounty (stx-get-balance tx-sender))
            (current-height burn-block-height)
            (current-tasks (get-tasks-by-category category))
        )
        (asserts! (> bounty u0) err-invalid-amount)
        (asserts! (> deadline current-height) err-invalid-amount)
        (asserts! (is-valid-category category) err-invalid-category)
        (try! (stx-transfer? bounty tx-sender (as-contract tx-sender)))
        (map-set tasks { task-id: task-id } {
            creator: tx-sender,
            title: title,
            description: description,
            bounty: bounty,
            deadline: deadline,
            status: "open",
            winner: none,
            created-at: current-height,
            category: category,
        })
        (map-set user-task-count { user: tx-sender } { count: (+ (get-user-task-count tx-sender) u1) })
        (map-set tasks-by-category { category: category } { task-ids: (unwrap! (as-max-len? (append current-tasks task-id) u1000)
            err-invalid-amount
        ) }
        )
        (var-set next-task-id (+ task-id u1))
        (ok task-id)
    )
)

(define-public (submit-task
        (task-id uint)
        (content (string-ascii 500))
    )
    (let (
            (task-data (unwrap! (get-task task-id) err-not-found))
            (submission-id (var-get next-submission-id))
            (current-height burn-block-height)
        )
        (asserts! (is-eq (get status task-data) "open") err-task-not-open)
        (asserts! (< current-height (get deadline task-data)) err-task-expired)
        (asserts! (not (is-eq tx-sender (get creator task-data)))
            err-cannot-submit-own-task
        )
        (asserts!
            (is-none (map-get? task-submissions {
                task-id: task-id,
                submitter: tx-sender,
            }))
            err-already-submitted
        )
        (map-set submissions { submission-id: submission-id } {
            task-id: task-id,
            submitter: tx-sender,
            content: content,
            submitted-at: current-height,
            status: "pending",
        })
        (map-set task-submissions {
            task-id: task-id,
            submitter: tx-sender,
        } { submission-id: submission-id }
        )
        (map-set user-submission-count { user: tx-sender } { count: (+ (get-user-submission-count tx-sender) u1) })
        (var-set next-submission-id (+ submission-id u1))
        (ok submission-id)
    )
)

(define-public (approve-submission
        (task-id uint)
        (submission-id uint)
    )
    (let (
            (task-data (unwrap! (get-task task-id) err-not-found))
            (submission-data (unwrap! (get-submission submission-id) err-submission-not-found))
            (bounty (get bounty task-data))
            (platform-fee (calculate-platform-fee bounty))
            (winner-amount (calculate-creator-amount bounty))
        )
        (asserts! (is-eq tx-sender (get creator task-data)) err-unauthorized)
        (asserts! (is-eq (get status task-data) "open") err-task-not-open)
        (asserts! (is-eq (get task-id submission-data) task-id) err-not-found)
        (asserts! (is-eq (get status submission-data) "pending") err-not-found)
        (try! (as-contract (stx-transfer? winner-amount tx-sender (get submitter submission-data))))
        (try! (as-contract (stx-transfer? platform-fee tx-sender contract-owner)))
        (map-set tasks { task-id: task-id }
            (merge task-data {
                status: "completed",
                winner: (some (get submitter submission-data)),
            })
        )
        (map-set submissions { submission-id: submission-id }
            (merge submission-data { status: "approved" })
        )
        (let (
                (submitter (get submitter submission-data))
                (current-rep (get-user-reputation submitter))
                (new-completed (+ (get total-completed current-rep) u1))
                (new-earned (+ (get total-earned current-rep) winner-amount))
                (new-success-rate (calculate-success-rate new-completed
                    (get total-rejected current-rep)
                ))
                (new-score (calculate-reputation-score new-completed
                    (get total-rejected current-rep) new-earned
                ))
                (completion-time (- burn-block-height (get submitted-at submission-data)))
            )
            (map-set user-reputation { user: submitter } {
                score: new-score,
                total-completed: new-completed,
                total-rejected: (get total-rejected current-rep),
                total-earned: new-earned,
                success-rate: new-success-rate,
            })
            (map-set user-performance-history {
                user: submitter,
                task-id: task-id,
            } {
                outcome: "approved",
                bounty-amount: winner-amount,
                completion-time: completion-time,
            })
        )
        (ok true)
    )
)

(define-public (reject-submission
        (task-id uint)
        (submission-id uint)
    )
    (let (
            (task-data (unwrap! (get-task task-id) err-not-found))
            (submission-data (unwrap! (get-submission submission-id) err-submission-not-found))
        )
        (asserts! (is-eq tx-sender (get creator task-data)) err-unauthorized)
        (asserts! (is-eq (get status task-data) "open") err-task-not-open)
        (asserts! (is-eq (get task-id submission-data) task-id) err-not-found)
        (asserts! (is-eq (get status submission-data) "pending") err-not-found)
        (map-set submissions { submission-id: submission-id }
            (merge submission-data { status: "rejected" })
        )
        (let (
                (submitter (get submitter submission-data))
                (current-rep (get-user-reputation submitter))
                (new-rejected (+ (get total-rejected current-rep) u1))
                (new-success-rate (calculate-success-rate (get total-completed current-rep)
                    new-rejected
                ))
                (new-score (calculate-reputation-score (get total-completed current-rep)
                    new-rejected (get total-earned current-rep)
                ))
                (completion-time (- burn-block-height (get submitted-at submission-data)))
            )
            (map-set user-reputation { user: submitter } {
                score: new-score,
                total-completed: (get total-completed current-rep),
                total-rejected: new-rejected,
                total-earned: (get total-earned current-rep),
                success-rate: new-success-rate,
            })
            (map-set user-performance-history {
                user: submitter,
                task-id: task-id,
            } {
                outcome: "rejected",
                bounty-amount: u0,
                completion-time: completion-time,
            })
        )
        (ok true)
    )
)

(define-public (cancel-task (task-id uint))
    (let (
            (task-data (unwrap! (get-task task-id) err-not-found))
            (bounty (get bounty task-data))
        )
        (asserts! (is-eq tx-sender (get creator task-data)) err-unauthorized)
        (asserts! (is-eq (get status task-data) "open") err-task-not-open)
        (try! (as-contract (stx-transfer? bounty tx-sender (get creator task-data))))
        (map-set tasks { task-id: task-id }
            (merge task-data { status: "cancelled" })
        )
        (ok true)
    )
)

(define-public (reclaim-expired-task (task-id uint))
    (let (
            (task-data (unwrap! (get-task task-id) err-not-found))
            (bounty (get bounty task-data))
        )
        (asserts! (is-eq tx-sender (get creator task-data)) err-unauthorized)
        (asserts! (is-eq (get status task-data) "open") err-task-not-open)
        (asserts! (is-task-expired task-id) err-not-found)
        (try! (as-contract (stx-transfer? bounty tx-sender (get creator task-data))))
        (map-set tasks { task-id: task-id }
            (merge task-data { status: "expired" })
        )
        (ok true)
    )
)

(define-public (update-platform-fee (new-fee uint))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (asserts! (<= new-fee u1000) err-invalid-amount)
        (var-set platform-fee-percentage new-fee)
        (ok true)
    )
)

(define-public (emergency-withdraw (amount uint))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (try! (as-contract (stx-transfer? amount tx-sender contract-owner)))
        (ok true)
    )
)

(define-public (create-category
        (category-id uint)
        (name (string-ascii 50))
    )
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (asserts! (is-none (get-category-name category-id)) err-already-exists)
        (map-set category-names { category-id: category-id } { name: name })
        (map-set tasks-by-category { category: category-id } { task-ids: (list) })
        (ok true)
    )
)

(define-public (update-user-reputation-manual
        (user principal)
        (score uint)
        (total-completed uint)
        (total-rejected uint)
        (total-earned uint)
    )
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (let ((success-rate (calculate-success-rate total-completed total-rejected)))
            (map-set user-reputation { user: user } {
                score: score,
                total-completed: total-completed,
                total-rejected: total-rejected,
                total-earned: total-earned,
                success-rate: success-rate,
            })
        )
        (ok true)
    )
)

(define-read-only (get-user-reputation-score (user principal))
    (get score (get-user-reputation user))
)

(define-read-only (get-user-success-rate (user principal))
    (get success-rate (get-user-reputation user))
)

(define-read-only (get-user-total-earned (user principal))
    (get total-earned (get-user-reputation user))
)

;; Dispute resolution read-only functions
(define-read-only (get-dispute-info (task-id uint))
    (map-get? task-disputes { task-id: task-id })
)

(define-read-only (get-dispute-config)
    {
        dispute-window: (var-get dispute-window),
        arbitration-fee: (var-get arbitration-fee),
        dispute-enabled: (var-get dispute-enabled)
    }
)

(define-read-only (get-arbitrator-stats (arbitrator principal))
    (default-to {
        total-resolved: u0,
        disputes-upheld: u0,
        disputes-rejected: u0
    }
        (map-get? arbitrator-stats { arbitrator: arbitrator })
    )
)

(define-read-only (is-authorized-arbitrator (arbitrator principal))
    (default-to false (get authorized (map-get? authorized-arbitrators { arbitrator: arbitrator })))
)

(define-read-only (can-raise-dispute (task-id uint) (user principal))
    (match (get-task task-id)
        task-data
            (and
                (var-get dispute-enabled)
                (is-none (get-dispute-info task-id))
                (is-some (get-user-submission-for-task task-id user))
                (match (get-user-submission-for-task task-id user)
                    submission (is-eq (get status submission) "rejected")
                    false
                )
                (<= burn-block-height (+ (get-dispute-deadline task-id) (var-get dispute-window)))
            )
        false
    )
)

(define-read-only (get-dispute-deadline (task-id uint))
    (match (get-dispute-info task-id)
        dispute-data
            (match (get-user-submission-for-task task-id (get disputer dispute-data))
                submission (get submitted-at submission)
                u0
            )
        u0
    )
)

(define-read-only (calculate-dispute-deadline (task-id uint) (user principal))
    (match (get-user-submission-for-task task-id user)
        submission (+ (get submitted-at submission) (var-get dispute-window))
        u0
    )
)

;; Dispute resolution public functions
(define-public (raise-dispute
        (task-id uint)
        (reason (string-utf8 500))
    )
    (let (
            (task-data (unwrap! (get-task task-id) err-not-found))
            (user-submission (unwrap! (get-user-submission-for-task task-id tx-sender) err-submission-not-found))
            (arbitration-fee-amount (var-get arbitration-fee))
        )
        (asserts! (var-get dispute-enabled) err-disputes-disabled)
        (asserts! (is-none (get-dispute-info task-id)) err-dispute-already-exists)
        (asserts! (is-eq (get status user-submission) "rejected") err-invalid-disputer)
        (asserts! (<= burn-block-height (+ (get submitted-at user-submission) (var-get dispute-window)))
            err-dispute-window-expired
        )
        (asserts! (>= (stx-get-balance tx-sender) arbitration-fee-amount) err-insufficient-arbitration-fee)
        (try! (stx-transfer? arbitration-fee-amount tx-sender (as-contract tx-sender)))
        (map-set task-disputes { task-id: task-id } {
            disputer: tx-sender,
            reason: reason,
            raised-at: burn-block-height,
            status: "pending",
            arbitrator: none,
            resolution: none
        })
        (ok true)
    )
)

(define-public (resolve-dispute
        (task-id uint)
        (uphold bool)
        (resolution (string-utf8 500))
    )
    (let (
            (dispute-data (unwrap! (get-dispute-info task-id) err-dispute-not-found))
            (task-data (unwrap! (get-task task-id) err-not-found))
            (arbitrator-current-stats (get-arbitrator-stats tx-sender))
            (arbitration-fee-amount (var-get arbitration-fee))
        )
        (asserts! (is-authorized-arbitrator tx-sender) err-not-arbitrator)
        (asserts! (is-eq (get status dispute-data) "pending") err-dispute-already-resolved)
        (if uphold
            (begin
                ;; Uphold dispute - refund bounty to disputer
                (try! (as-contract (stx-transfer? (get bounty task-data) tx-sender (get disputer dispute-data))))
                ;; Update dispute status
                (map-set task-disputes { task-id: task-id }
                    (merge dispute-data {
                        status: "upheld",
                        arbitrator: (some tx-sender),
                        resolution: (some resolution)
                    })
                )
                ;; Update arbitrator stats
                (map-set arbitrator-stats { arbitrator: tx-sender } {
                    total-resolved: (+ (get total-resolved arbitrator-current-stats) u1),
                    disputes-upheld: (+ (get disputes-upheld arbitrator-current-stats) u1),
                    disputes-rejected: (get disputes-rejected arbitrator-current-stats)
                })
            )
            (begin
                ;; Reject dispute - keep bounty in contract
                (map-set task-disputes { task-id: task-id }
                    (merge dispute-data {
                        status: "rejected",
                        arbitrator: (some tx-sender),
                        resolution: (some resolution)
                    })
                )
                ;; Update arbitrator stats
                (map-set arbitrator-stats { arbitrator: tx-sender } {
                    total-resolved: (+ (get total-resolved arbitrator-current-stats) u1),
                    disputes-upheld: (get disputes-upheld arbitrator-current-stats),
                    disputes-rejected: (+ (get disputes-rejected arbitrator-current-stats) u1)
                })
            )
        )
        (ok true)
    )
)

(define-public (add-arbitrator (arbitrator principal))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (map-set authorized-arbitrators { arbitrator: arbitrator } { authorized: true })
        (ok true)
    )
)

(define-public (remove-arbitrator (arbitrator principal))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (map-set authorized-arbitrators { arbitrator: arbitrator } { authorized: false })
        (ok true)
    )
)

(define-public (update-dispute-config
        (new-window uint)
        (new-fee uint)
    )
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (asserts! (> new-window u0) err-invalid-amount)
        (asserts! (>= new-fee u0) err-invalid-amount)
        (var-set dispute-window new-window)
        (var-set arbitration-fee new-fee)
        (ok true)
    )
)

(define-public (toggle-disputes (enabled bool))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (var-set dispute-enabled enabled)
        (ok true)
    )
)
