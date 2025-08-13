# 🎯 Task Bounty Platform

A decentralized task marketplace built on Stacks blockchain where users can post tasks with STX bounty rewards and submit work for verification and payment.

## ✨ Features

- 📝 **Create Tasks** - Post tasks with STX bounty payments
- 🎯 **Submit Work** - Submit solutions to open tasks
- ✅ **Verify & Approve** - Task creators can approve/reject submissions
- 💰 **Automatic Payouts** - Winners receive bounty minus platform fee
- ⏰ **Deadline Management** - Tasks have deadlines and can expire
- 🔄 **Task Lifecycle** - Complete status tracking (open → completed/cancelled/expired)

## 🚀 Quick Start

### For Task Creators

1. **Create a Task**
   ```clarity
   (contract-call? .Task-Bounty-Platform create-task "Build a website" "Need a simple landing page" u1000)
   ```

2. **Review Submissions**
   ```clarity
   (contract-call? .Task-Bounty-Platform approve-submission u1 u1)
   ```

3. **Cancel or Reclaim**
   ```clarity
   (contract-call? .Task-Bounty-Platform cancel-task u1)
   (contract-call? .Task-Bounty-Platform reclaim-expired-task u1)
   ```

### For Task Workers

1. **Submit Work**
   ```clarity
   (contract-call? .Task-Bounty-Platform submit-task u1 "Here is my completed work: https://example.com")
   ```

2. **Check Status**
   ```clarity
   (contract-call? .Task-Bounty-Platform get-user-submission-for-task u1 'SP1234...)
   ```

## 📊 Contract Functions

### 🔍 Read-Only Functions

| Function | Description |
|----------|-------------|
| `get-task` | Get task details by ID |
| `get-submission` | Get submission details by ID |
| `get-user-submission-for-task` | Get user's submission for specific task |
| `get-user-task-count` | Get number of tasks created by user |
| `get-user-submission-count` | Get number of submissions by user |
| `is-task-expired` | Check if task deadline has passed |
| `calculate-platform-fee` | Calculate platform fee for amount |

### ✍️ Public Functions

| Function | Description | Access |
|----------|-------------|---------|
| `create-task` | Create new task with bounty | Anyone |
| `submit-task` | Submit work for task | Anyone (except creator) |
| `approve-submission` | Approve submission and pay bounty | Task Creator |
| `reject-submission` | Reject submission | Task Creator |
| `cancel-task` | Cancel open task and refund | Task Creator |
| `reclaim-expired-task` | Reclaim bounty from expired task | Task Creator |
| `update-platform-fee` | Update platform fee percentage | Contract Owner |
| `emergency-withdraw` | Emergency fund withdrawal | Contract Owner |

## 💰 Fee Structure

- **Platform Fee**: 2.5% (250 basis points) of bounty amount
- **Winner Payout**: 97.5% of bounty amount
- Fees are automatically deducted when approving submissions

## 🔒 Security Features

- ✅ Only task creators can approve/reject their submissions
- ✅ Users cannot submit to their own tasks
- ✅ One submission per user per task
- ✅ Deadline enforcement
- ✅ Balance validation before task creation
- ✅ Emergency controls for contract owner

## 📋 Task Lifecycle

```mermaid
graph TD
    A[Create Task] --> B[Open]
    B --> C[Submit Work]
    C --> D[Pending Review]
    D --> E[Approved] 
    D --> F[Rejected]
    B --> G[Cancelled]
    B --> H[Expired]
    E --> I[Completed]
```

## 🛠️ Development

### Testing
```bash
npm install
npm test
```

### Type Checking
```bash
clarinet check
```

### Console
```bash
clarinet console
```

## 📝 Error Codes

| Code | Description |
|------|-------------|
| u100 | Owner only operation |
| u101 | Task/submission not found |
| u102 | Already exists |
| u103 | Invalid amount |
| u104 | Task not open |
| u105 | Unauthorized |
| u106 | Insufficient balance |
| u107 | Task expired |
| u108 | Already submitted |
| u109 | Submission not found |
| u110 | Cannot submit to own task |



Built with ❤️ on Stacks blockchain
