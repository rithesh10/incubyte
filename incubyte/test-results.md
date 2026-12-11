# Test Results

**Command:** `npm test -- --run`

**Result:** Passed

- Test files: 3 passed
- Tests: 104 passed

The booking controller tests cover ticket booking, admin seat additions, retrieving the authenticated user's bookings, and cancelling bookings. The shared booking request fixture uses the authenticated user's `_id`, matching the controller's `req.user` shape.

**Type check:** `npm exec -- tsc --noEmit` passed.
