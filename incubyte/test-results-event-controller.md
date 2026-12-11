# Event Controller Test Results

- Command: `npm test -- --run tests/unit/event.controller.test.ts --reporter=verbose`
- Test file: `tests/unit/event.controller.test.ts`
- Result: **Failed**
- Tests: **43 total; 33 passed; 10 failed**

The passing tests cover event creation, listing upcoming events, and searching events. The failures are in the update and delete event cases because those controller handlers are not implemented yet.

The test command's verbose output included stack traces for intentionally simulated database and validation errors; those are expected within their corresponding test cases.
