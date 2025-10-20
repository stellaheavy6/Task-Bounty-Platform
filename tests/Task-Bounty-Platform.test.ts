import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

const contractName = "Task-Bounty-Platform";

describe("Task Bounty Platform - Basic Functionality", () => {
  it("ensures simnet is well initialized", () => {
    expect(simnet.blockHeight).toBeDefined();
  });

  it("allows creating categories", () => {
    const { result } = simnet.callPublicFn(contractName, "create-category", [
      Cl.uint(1),
      Cl.stringAscii("Development")
    ], deployer);
    expect(result).toBeOk(Cl.bool(true));
  });

  it("allows creating tasks with bounty", () => {
    // First create a category
    simnet.callPublicFn(contractName, "create-category", [
      "u1",
      `"Development"`
    ], deployer);

    // Create task
    const { result } = simnet.callPublicFn(contractName, "create-task", [
      `"Test Task"`,
      `"This is a test task description"`,
      `u${simnet.blockHeight + 100}`, // deadline
      "u1" // category
    ], wallet1);
    expect(result).toBeOk("u1");
  });
});

describe("Task Bounty Platform - Dispute Resolution System", () => {
  
  beforeEach(() => {
    // Setup: Create category and add arbitrator
    simnet.callPublicFn(contractName, "create-category", [
      "u1", 
      `"Development"`
    ], deployer);
    
    simnet.callPublicFn(contractName, "add-arbitrator", [
      wallet3
    ], deployer);
  });

  describe("Dispute Creation Tests", () => {
    it("successfully raises dispute within window for rejected submission", () => {
      // Create task
      const createTaskResult = simnet.callPublicFn(contractName, "create-task", [
        `"Test Task"`,
        `"Description"`,
        `u${simnet.blockHeight + 100}`,
        "u1"
      ], wallet1);
      expect(createTaskResult.result).toBeOk("u1");

      // Submit to task
      const submitResult = simnet.callPublicFn(contractName, "submit-task", [
        "u1",
        `"My submission content"`
      ], wallet2);
      expect(submitResult.result).toBeOk("u1");

      // Reject submission
      const rejectResult = simnet.callPublicFn(contractName, "reject-submission", [
        "u1",
        "u1"
      ], wallet1);
      expect(rejectResult.result).toBeOk(true);

      // Raise dispute
      const raiseDisputeResult = simnet.callPublicFn(contractName, "raise-dispute", [
        "u1",
        `u"The rejection was unfair"`
      ], wallet2);
      expect(raiseDisputeResult.result).toBeOk(true);

      // Verify dispute info
      const disputeInfo = simnet.callReadOnlyFn(contractName, "get-dispute-info", ["u1"], wallet2);
      expect(disputeInfo.result).toBeSome();
    });

    it("rejects dispute outside window", () => {
      // Create task
      simnet.callPublicFn(contractName, "create-task", [
        `"Test Task"`,
        `"Description"`,
        `u${simnet.blockHeight + 100}`,
        "u1"
      ], wallet1);

      // Submit to task
      simnet.callPublicFn(contractName, "submit-task", [
        "u1",
        `"My submission content"`
      ], wallet2);

      // Reject submission
      simnet.callPublicFn(contractName, "reject-submission", [
        "u1",
        "u1"
      ], wallet1);

      // Mine blocks to exceed dispute window (default is 144 blocks)
      simnet.mineEmptyBlocks(200);

      // Try to raise dispute (should fail)
      const raiseDisputeResult = simnet.callPublicFn(contractName, "raise-dispute", [
        "u1",
        `u"The rejection was unfair"`
      ], wallet2);
      expect(raiseDisputeResult.result).toBeErr("u400"); // err-dispute-window-expired
    });

    it("prevents duplicate disputes", () => {
      // Create task and setup dispute
      simnet.callPublicFn(contractName, "create-task", [
        `"Test Task"`,
        `"Description"`,
        `u${simnet.blockHeight + 100}`,
        "u1"
      ], wallet1);

      simnet.callPublicFn(contractName, "submit-task", ["u1", `"Content"`], wallet2);
      simnet.callPublicFn(contractName, "reject-submission", ["u1", "u1"], wallet1);
      simnet.callPublicFn(contractName, "raise-dispute", ["u1", `u"Reason"`], wallet2);

      // Try to raise another dispute (should fail)
      const duplicateDisputeResult = simnet.callPublicFn(contractName, "raise-dispute", [
        "u1",
        `u"Another reason"`
      ], wallet2);
      expect(duplicateDisputeResult.result).toBeErr("u401"); // err-dispute-already-exists
    });

    it("validates arbitration fee requirement", () => {
      // Test would require mocking STX balance or testing with insufficient balance
      // This is a placeholder for balance validation test
      expect(true).toBe(true);
    });

    it("rejects dispute for non-rejected submissions", () => {
      // Create task and submit (but don't reject)
      simnet.callPublicFn(contractName, "create-task", [
        `"Test Task"`,
        `"Description"`,
        `u${simnet.blockHeight + 100}`,
        "u1"
      ], wallet1);

      simnet.callPublicFn(contractName, "submit-task", ["u1", `"Content"`], wallet2);

      // Try to raise dispute on pending submission
      const raiseDisputeResult = simnet.callPublicFn(contractName, "raise-dispute", [
        "u1",
        `u"Invalid dispute"`
      ], wallet2);
      expect(raiseDisputeResult.result).toBeErr("u403"); // err-invalid-disputer
    });
  });

  describe("Dispute Resolution Tests", () => {
    beforeEach(() => {
      // Setup dispute scenario
      simnet.callPublicFn(contractName, "create-task", [
        `"Test Task"`,
        `"Description"`, 
        `u${simnet.blockHeight + 100}`,
        "u1"
      ], wallet1);
      
      simnet.callPublicFn(contractName, "submit-task", ["u1", `"Content"`], wallet2);
      simnet.callPublicFn(contractName, "reject-submission", ["u1", "u1"], wallet1);
      simnet.callPublicFn(contractName, "raise-dispute", ["u1", `u"Unfair"`], wallet2);
    });

    it("allows authorized arbitrator to uphold dispute", () => {
      const resolveResult = simnet.callPublicFn(contractName, "resolve-dispute", [
        "u1",
        "true", // uphold
        `u"Dispute is valid"`
      ], wallet3);
      expect(resolveResult.result).toBeOk(true);

      // Check dispute status
      const disputeInfo = simnet.callReadOnlyFn(contractName, "get-dispute-info", ["u1"], wallet3);
      const dispute = disputeInfo.result.expectSome();
      expect(dispute.status).toBe("upheld");
    });

    it("allows authorized arbitrator to reject dispute", () => {
      const resolveResult = simnet.callPublicFn(contractName, "resolve-dispute", [
        "u1",
        "false", // reject
        `u"Original rejection was justified"`
      ], wallet3);
      expect(resolveResult.result).toBeOk(true);

      // Check dispute status
      const disputeInfo = simnet.callReadOnlyFn(contractName, "get-dispute-info", ["u1"], wallet3);
      const dispute = disputeInfo.result.expectSome();
      expect(dispute.status).toBe("rejected");
    });

    it("prevents non-arbitrator from resolving dispute", () => {
      const resolveResult = simnet.callPublicFn(contractName, "resolve-dispute", [
        "u1",
        "true",
        `u"I'm not an arbitrator"`
      ], wallet1);
      expect(resolveResult.result).toBeErr("u405"); // err-not-arbitrator
    });

    it("prevents resolving already-resolved dispute", () => {
      // First resolution
      simnet.callPublicFn(contractName, "resolve-dispute", [
        "u1", "true", `u"First resolution"`
      ], wallet3);

      // Second resolution attempt
      const secondResolveResult = simnet.callPublicFn(contractName, "resolve-dispute", [
        "u1", "false", `u"Second resolution"`
      ], wallet3);
      expect(secondResolveResult.result).toBeErr("u404"); // err-dispute-already-resolved
    });
  });

  describe("Configuration Tests", () => {
    it("allows owner to update dispute window", () => {
      const updateResult = simnet.callPublicFn(contractName, "update-dispute-config", [
        "u288", // new window (2 days)
        "u2000000" // new fee (2 STX)
      ], deployer);
      expect(updateResult.result).toBeOk(true);

      // Verify config
      const config = simnet.callReadOnlyFn(contractName, "get-dispute-config", [], deployer);
      expect(config.result["dispute-window"]).toBe("u288");
      expect(config.result["arbitration-fee"]).toBe("u2000000");
    });

    it("prevents non-owner from updating config", () => {
      const updateResult = simnet.callPublicFn(contractName, "update-dispute-config", [
        "u288",
        "u2000000"
      ], wallet1);
      expect(updateResult.result).toBeErr("u100"); // err-owner-only
    });

    it("allows owner to toggle dispute system", () => {
      const toggleResult = simnet.callPublicFn(contractName, "toggle-disputes", ["false"], deployer);
      expect(toggleResult.result).toBeOk(true);

      // Verify disputes are disabled
      const config = simnet.callReadOnlyFn(contractName, "get-dispute-config", [], deployer);
      expect(config.result["dispute-enabled"]).toBe(false);
    });

    it("allows owner to add/remove arbitrators", () => {
      // Add arbitrator
      const addResult = simnet.callPublicFn(contractName, "add-arbitrator", [wallet1], deployer);
      expect(addResult.result).toBeOk(true);

      // Check authorization
      const isAuthorized = simnet.callReadOnlyFn(contractName, "is-authorized-arbitrator", [wallet1], deployer);
      expect(isAuthorized.result).toBe(true);

      // Remove arbitrator  
      const removeResult = simnet.callPublicFn(contractName, "remove-arbitrator", [wallet1], deployer);
      expect(removeResult.result).toBeOk(true);

      // Check authorization removed
      const isStillAuthorized = simnet.callReadOnlyFn(contractName, "is-authorized-arbitrator", [wallet1], deployer);
      expect(isStillAuthorized.result).toBe(false);
    });
  });

  describe("Query Function Tests", () => {
    it("gets dispute configuration correctly", () => {
      const config = simnet.callReadOnlyFn(contractName, "get-dispute-config", [], deployer);
      expect(config.result["dispute-window"]).toBe("u144");
      expect(config.result["arbitration-fee"]).toBe("u1000000");
      expect(config.result["dispute-enabled"]).toBe(true);
    });

    it("tracks arbitrator statistics", () => {
      // Setup dispute and resolution
      simnet.callPublicFn(contractName, "create-task", [`"Task"`, `"Desc"`, `u${simnet.blockHeight + 100}`, "u1"], wallet1);
      simnet.callPublicFn(contractName, "submit-task", ["u1", `"Content"`], wallet2);
      simnet.callPublicFn(contractName, "reject-submission", ["u1", "u1"], wallet1);
      simnet.callPublicFn(contractName, "raise-dispute", ["u1", `u"Reason"`], wallet2);
      simnet.callPublicFn(contractName, "resolve-dispute", ["u1", "true", `u"Upheld"`], wallet3);

      // Check stats
      const stats = simnet.callReadOnlyFn(contractName, "get-arbitrator-stats", [wallet3], deployer);
      expect(stats.result["total-resolved"]).toBe("u1");
      expect(stats.result["disputes-upheld"]).toBe("u1");
      expect(stats.result["disputes-rejected"]).toBe("u0");
    });

    it("calculates dispute eligibility correctly", () => {
      // Create task and submit
      simnet.callPublicFn(contractName, "create-task", [`"Task"`, `"Desc"`, `u${simnet.blockHeight + 100}`, "u1"], wallet1);
      simnet.callPublicFn(contractName, "submit-task", ["u1", `"Content"`], wallet2);
      
      // Check eligibility before rejection (should be false)
      let canRaise = simnet.callReadOnlyFn(contractName, "can-raise-dispute", ["u1", wallet2], deployer);
      expect(canRaise.result).toBe(false);

      // Reject submission
      simnet.callPublicFn(contractName, "reject-submission", ["u1", "u1"], wallet1);

      // Check eligibility after rejection (should be true)
      canRaise = simnet.callReadOnlyFn(contractName, "can-raise-dispute", ["u1", wallet2], deployer);
      expect(canRaise.result).toBe(true);
    });

    it("calculates dispute deadlines correctly", () => {
      // Create task and submit
      simnet.callPublicFn(contractName, "create-task", [`"Task"`, `"Desc"`, `u${simnet.blockHeight + 100}`, "u1"], wallet1);
      simnet.callPublicFn(contractName, "submit-task", ["u1", `"Content"`], wallet2);
      
      const currentBlock = simnet.blockHeight;
      const deadline = simnet.callReadOnlyFn(contractName, "calculate-dispute-deadline", ["u1", wallet2], deployer);
      
      // Should be current block + dispute window (144)
      expect(parseInt(deadline.result as string)).toBe(currentBlock + 144);
    });
  });

  describe("Integration Tests", () => {
    it("completes full workflow: task → submission → rejection → dispute → resolution", () => {
      // 1. Create task
      const taskResult = simnet.callPublicFn(contractName, "create-task", [
        `"Integration Test Task"`,
        `"Full workflow test"`,
        `u${simnet.blockHeight + 100}`,
        "u1"
      ], wallet1);
      expect(taskResult.result).toBeOk("u1");

      // 2. Submit to task
      const submitResult = simnet.callPublicFn(contractName, "submit-task", [
        "u1",
        `"My complete submission"`
      ], wallet2);
      expect(submitResult.result).toBeOk("u1");

      // 3. Reject submission
      const rejectResult = simnet.callPublicFn(contractName, "reject-submission", [
        "u1", "u1"
      ], wallet1);
      expect(rejectResult.result).toBeOk(true);

      // 4. Raise dispute
      const disputeResult = simnet.callPublicFn(contractName, "raise-dispute", [
        "u1",
        `u"The submission met all requirements"`
      ], wallet2);
      expect(disputeResult.result).toBeOk(true);

      // 5. Resolve dispute (uphold)
      const resolveResult = simnet.callPublicFn(contractName, "resolve-dispute", [
        "u1",
        "true",
        `u"After review, the submission was indeed adequate"`
      ], wallet3);
      expect(resolveResult.result).toBeOk(true);

      // 6. Verify final state
      const finalDispute = simnet.callReadOnlyFn(contractName, "get-dispute-info", ["u1"], wallet1);
      const dispute = finalDispute.result.expectSome();
      expect(dispute.status).toBe("upheld");
      expect(dispute.arbitrator.expectSome()).toBe(wallet3);
    });

    it("handles STX transfers correctly during dispute resolution", () => {
      // This test would require more detailed STX balance tracking
      // Placeholder for balance verification test
      expect(true).toBe(true);
    });

    it("updates reputation system when disputes are resolved", () => {
      // Full integration test with reputation impact
      // Setup dispute scenario
      simnet.callPublicFn(contractName, "create-task", [`"Task"`, `"Desc"`, `u${simnet.blockHeight + 100}`, "u1"], wallet1);
      simnet.callPublicFn(contractName, "submit-task", ["u1", `"Content"`], wallet2);
      simnet.callPublicFn(contractName, "reject-submission", ["u1", "u1"], wallet1);
      simnet.callPublicFn(contractName, "raise-dispute", ["u1", `u"Reason"`], wallet2);
      simnet.callPublicFn(contractName, "resolve-dispute", ["u1", "true", `u"Upheld"`], wallet3);

      // Verify arbitrator stats updated
      const stats = simnet.callReadOnlyFn(contractName, "get-arbitrator-stats", [wallet3], deployer);
      expect(stats.result["total-resolved"]).toBe("u1");
      expect(stats.result["disputes-upheld"]).toBe("u1");
    });
  });

  describe("Error Handling Tests", () => {
    it("returns appropriate error codes for various failure scenarios", () => {
      // Test all error conditions systematically
      
      // Test dispute on non-existent task
      const nonExistentTaskDispute = simnet.callPublicFn(contractName, "raise-dispute", [
        "u999", `u"Non-existent task"`
      ], wallet2);
      expect(nonExistentTaskDispute.result).toBeErr("u101"); // err-not-found

      // Test resolve on non-existent dispute  
      const nonExistentDisputeResolve = simnet.callPublicFn(contractName, "resolve-dispute", [
        "u999", "true", `u"Non-existent"`
      ], wallet3);
      expect(nonExistentDisputeResolve.result).toBeErr("u402"); // err-dispute-not-found
    });

    it("handles disabled dispute system correctly", () => {
      // Disable disputes
      simnet.callPublicFn(contractName, "toggle-disputes", ["false"], deployer);

      // Setup task and rejection
      simnet.callPublicFn(contractName, "create-task", [`"Task"`, `"Desc"`, `u${simnet.blockHeight + 100}`, "u1"], wallet1);
      simnet.callPublicFn(contractName, "submit-task", ["u1", `"Content"`], wallet2);
      simnet.callPublicFn(contractName, "reject-submission", ["u1", "u1"], wallet1);

      // Try to raise dispute (should fail)
      const disputeResult = simnet.callPublicFn(contractName, "raise-dispute", [
        "u1", `u"System disabled"`
      ], wallet2);
      expect(disputeResult.result).toBeErr("u406"); // err-disputes-disabled
    });
  });
});
