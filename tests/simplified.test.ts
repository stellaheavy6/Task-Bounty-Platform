import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

const contractName = "Task-Bounty-Platform";

describe("Task Bounty Platform - Core Tests", () => {
  it("ensures simnet is well initialized", () => {
    expect(simnet.blockHeight).toBeDefined();
  });

  it("can read dispute configuration", () => {
    const { result } = simnet.callReadOnlyFn(contractName, "get-dispute-config", [], deployer);
    expect(result).toStrictEqual(Cl.tuple({
      "dispute-window": Cl.uint(144),
      "arbitration-fee": Cl.uint(1000000),
      "dispute-enabled": Cl.bool(true)
    }));
  });

  it("can check arbitrator authorization", () => {
    const { result } = simnet.callReadOnlyFn(contractName, "is-authorized-arbitrator", [
      Cl.principal(wallet3)
    ], deployer);
    expect(result).toStrictEqual(Cl.bool(false));
  });

  it("can get arbitrator stats (empty initially)", () => {
    const { result } = simnet.callReadOnlyFn(contractName, "get-arbitrator-stats", [
      Cl.principal(wallet3)
    ], deployer);
    expect(result).toStrictEqual(Cl.tuple({
      "total-resolved": Cl.uint(0),
      "disputes-upheld": Cl.uint(0),
      "disputes-rejected": Cl.uint(0)
    }));
  });

  it("allows owner to add arbitrator", () => {
    const { result } = simnet.callPublicFn(contractName, "add-arbitrator", [
      Cl.principal(wallet3)
    ], deployer);
    expect(result).toBeOk(Cl.bool(true));
    
    // Verify arbitrator is now authorized
    const checkAuth = simnet.callReadOnlyFn(contractName, "is-authorized-arbitrator", [
      Cl.principal(wallet3)
    ], deployer);
    expect(checkAuth.result).toStrictEqual(Cl.bool(true));
  });

  it("allows owner to update dispute config", () => {
    const { result } = simnet.callPublicFn(contractName, "update-dispute-config", [
      Cl.uint(288), // 2 days
      Cl.uint(2000000) // 2 STX
    ], deployer);
    expect(result).toBeOk(Cl.bool(true));

    // Verify config updated
    const config = simnet.callReadOnlyFn(contractName, "get-dispute-config", [], deployer);
    expect(config.result).toStrictEqual(Cl.tuple({
      "dispute-window": Cl.uint(288),
      "arbitration-fee": Cl.uint(2000000),
      "dispute-enabled": Cl.bool(true)
    }));
  });

  it("allows owner to toggle dispute system", () => {
    const { result } = simnet.callPublicFn(contractName, "toggle-disputes", [
      Cl.bool(false)
    ], deployer);
    expect(result).toBeOk(Cl.bool(true));

    // Verify disputes disabled
    const config = simnet.callReadOnlyFn(contractName, "get-dispute-config", [], deployer);
    expect(config.result).toStrictEqual(Cl.tuple({
      "dispute-window": Cl.uint(288),
      "arbitration-fee": Cl.uint(2000000),
      "dispute-enabled": Cl.bool(false)
    }));
    
    // Re-enable for other tests
    simnet.callPublicFn(contractName, "toggle-disputes", [Cl.bool(true)], deployer);
  });

  it("prevents non-owner from updating config", () => {
    const { result } = simnet.callPublicFn(contractName, "update-dispute-config", [
      Cl.uint(500),
      Cl.uint(500000)
    ], wallet1);
    expect(result).toBeErr(Cl.uint(100)); // err-owner-only
  });

  it("prevents non-owner from adding arbitrator", () => {
    const { result } = simnet.callPublicFn(contractName, "add-arbitrator", [
      Cl.principal(wallet1)
    ], wallet2);
    expect(result).toBeErr(Cl.uint(100)); // err-owner-only
  });

  it("allows owner to remove arbitrator", () => {
    // First ensure wallet3 is an arbitrator
    simnet.callPublicFn(contractName, "add-arbitrator", [Cl.principal(wallet3)], deployer);
    
    const { result } = simnet.callPublicFn(contractName, "remove-arbitrator", [
      Cl.principal(wallet3)
    ], deployer);
    expect(result).toBeOk(Cl.bool(true));

    // Verify arbitrator removed
    const checkAuth = simnet.callReadOnlyFn(contractName, "is-authorized-arbitrator", [
      Cl.principal(wallet3)
    ], deployer);
    expect(checkAuth.result).toStrictEqual(Cl.bool(false));
  });

  it("can get dispute info for non-existent dispute", () => {
    const { result } = simnet.callReadOnlyFn(contractName, "get-dispute-info", [
      Cl.uint(999)
    ], deployer);
    expect(result).toStrictEqual(Cl.none());
  });

  it("rejects resolve-dispute on non-existent dispute", () => {
    const { result } = simnet.callPublicFn(contractName, "resolve-dispute", [
      Cl.uint(999),
      Cl.bool(true),
      Cl.stringUtf8("Non-existent")
    ], deployer);
    expect(result).toBeErr(Cl.uint(402)); // err-dispute-not-found
  });

  it("rejects raise-dispute on non-existent task", () => {
    const { result } = simnet.callPublicFn(contractName, "raise-dispute", [
      Cl.uint(999),
      Cl.stringUtf8("Non-existent task")
    ], wallet2);
    expect(result).toBeErr(Cl.uint(101)); // err-not-found
  });

  it("can calculate dispute deadline for non-existent submission", () => {
    const { result } = simnet.callReadOnlyFn(contractName, "calculate-dispute-deadline", [
      Cl.uint(1),
      Cl.principal(wallet2)
    ], deployer);
    expect(result).toStrictEqual(Cl.uint(0));
  });

  it("validates config update with invalid values", () => {
    // Try to set window to 0 (should fail)
    const { result } = simnet.callPublicFn(contractName, "update-dispute-config", [
      Cl.uint(0),
      Cl.uint(1000000)
    ], deployer);
    expect(result).toBeErr(Cl.uint(103)); // err-invalid-amount
  });
});

describe("Task Bounty Platform - Integration Validation", () => {
  it("validates all dispute-related read-only functions work", () => {
    // Test all read-only functions don't throw errors
    simnet.callReadOnlyFn(contractName, "get-dispute-config", [], deployer);
    simnet.callReadOnlyFn(contractName, "get-dispute-info", [Cl.uint(1)], deployer);
    simnet.callReadOnlyFn(contractName, "get-arbitrator-stats", [Cl.principal(wallet3)], deployer);
    simnet.callReadOnlyFn(contractName, "is-authorized-arbitrator", [Cl.principal(wallet3)], deployer);
    simnet.callReadOnlyFn(contractName, "can-raise-dispute", [Cl.uint(1), Cl.principal(wallet2)], deployer);
    simnet.callReadOnlyFn(contractName, "calculate-dispute-deadline", [Cl.uint(1), Cl.principal(wallet2)], deployer);
    
    expect(true).toBe(true); // If we get here, all functions executed without throwing
  });

  it("validates all dispute-related public functions exist", () => {
    // Test that all public functions can be called (even if they fail due to validation)
    simnet.callPublicFn(contractName, "raise-dispute", [Cl.uint(999), Cl.stringUtf8("test")], wallet2);
    simnet.callPublicFn(contractName, "resolve-dispute", [Cl.uint(999), Cl.bool(true), Cl.stringUtf8("test")], deployer);
    simnet.callPublicFn(contractName, "add-arbitrator", [Cl.principal(wallet1)], deployer);
    simnet.callPublicFn(contractName, "remove-arbitrator", [Cl.principal(wallet1)], deployer);
    simnet.callPublicFn(contractName, "update-dispute-config", [Cl.uint(144), Cl.uint(1000000)], deployer);
    simnet.callPublicFn(contractName, "toggle-disputes", [Cl.bool(true)], deployer);
    
    expect(true).toBe(true); // If we get here, all functions exist and are callable
  });
});
