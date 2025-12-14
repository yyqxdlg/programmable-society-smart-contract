# 💍 Decentralized Family Registry (DFR) Protocol

> A decentralized application (DApp) for managing marriage relationships, joint assets, and family records on the Ethereum blockchain.

## 📖 Abstract
The **Marriage Registry Protocol** is a trustless framework designed to replace traditional civil registries. It enforces algorithmic fairness in joint asset management and marriage dissolution. Unlike paper records, this protocol ensures that:
1.  **Assets are safe:** Withdrawals require dual approval.
2.  **Divorce is fair:** Assets are automatically split 50/50 upon dissolution.
3.  **Lineage is immutable:** Child birth records are permanently stored on-chain.

## 🚀 Installation & Usage

### 1. Installation
npm install

### 2. Mandatory Tests
npx hardhat test

### 3. Code Coverage (Bonus: 100%)
npx hardhat coverage

### 4. Fuzzing Test (Bonus)
npx hardhat test test/fuzzTest.js

### 5. Run DApp
1. **Start Node:** npx hardhat node
2. **Deploy:** npx hardhat run scripts/deploy.js --network localhost
3. **Update** index.html with the new Contract Address.
4. **Open** index.html with Live Server and connect MetaMask to Localhost.

## 💻 Frontend DApp Features & User Guide

The included Frontend DApp (`index.html`) provides a visual interface to interact with the smart contract protocol. It is designed to demonstrate the full lifecycle of an on-chain marriage.

### ✨ Key Features
* **Real-Time Dashboard**: Instantly view your civil status (Single/Married), spouse's address, and the joint ETH balance.
* **Secure Handshakes**: Implements the 2-step "Request & Accept" logic for marriage and withdrawals, ensuring mutual consent.
* **Family Registry**: A privacy-preserving interface to record child births on-chain.
* **One-Click Divorce**: Executes the automated 50/50 asset split and marriage dissolution in a single transaction.

### 🕹️ Step-by-Step User Guide

To demonstrate the protocol, follow this workflow using two different MetaMask accounts (e.g., **Alice** and **Bob**).

#### 1. Marriage Registration (The Handshake)
1.  **Login as Alice:** Connect Wallet. The status will show "SINGLE".
2.  **Request:** Enter Bob's address in the "Partner Address" box and click **"Request Marriage"**.
3.  **Switch to Bob:** Switch your MetaMask account to Bob.
4.  **Accept:** Enter Alice's address and click **"Accept Marriage"**.
5.  **Result:** The dashboard will update to "MARRIED 💍" for both users.

#### 2. Joint Asset Management
1.  **Deposit:** As Bob, enter `5` ETH in the "Assets" section and click **"Deposit"**. The "Joint Balance" will update to 5.0.
2.  **Request Withdrawal:** As Bob, try to withdraw `1` ETH. Enter amount `1` and recipient address, then click **"1. Request Withdraw"**.
    * *Note: Funds do not move yet. The protocol requires spousal approval.*
3.  **Confirm Withdrawal:** **Switch to Alice**. Click **"2. Confirm Withdraw"**.
    * *Result:* The funds are now transferred, and the joint balance decreases to 4.0.

#### 3. child birth Recording
1.  Enter a child's name (e.g., "Charlie") in the "Children" section.
2.  Click **"Record Birth"**.
3.  The DApp hashes the name and stores it on-chain. The "Children IDs" count will increment.

#### 4. Dissolution (Divorce)
1.  **Action:** Either Alice or Bob can click the red **"Finalize Divorce"** button.
2.  **Protocol Execution:**
    * The contract calculates the remaining joint balance (e.g., 4.0 ETH).
    * It automatically sends 2.0 ETH to Alice and 2.0 ETH to Bob.
    * It terminates the marriage struct.
3.  **Result:** Status reverts to "SINGLE", and the Joint Balance resets to 0.
