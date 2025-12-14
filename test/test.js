import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import hre from "hardhat";

const { ethers } = hre;

describe("MarriageRegistry", function () {
  // 部署夹具 (Fixture)
  async function deployMarriageFixture() {
    const [owner, addr1, addr2, addr3] = await ethers.getSigners();
    const MarriageRegistry = await ethers.getContractFactory("MarriageRegistry");
    const marriageRegistry = await MarriageRegistry.deploy();

    return { marriageRegistry, owner, addr1, addr2, addr3 };
  }

  describe("1. Marriage Registration", function () {
    it("Should allow two users to marry", async function () {
      const { marriageRegistry, addr1, addr2 } = await loadFixture(deployMarriageFixture);

      await marriageRegistry.connect(addr1).requestMarriage(addr2.address);
      
      await expect(marriageRegistry.connect(addr2).acceptMarriage(addr1.address))
        .to.emit(marriageRegistry, "MarriageRegistered");

      expect(await marriageRegistry.isMarriedTo(addr1.address)).to.equal(addr2.address);
      expect(await marriageRegistry.isMarriedTo(addr2.address)).to.equal(addr1.address);
      
      const details = await marriageRegistry.getMarriageDetails(addr1.address);
      expect(details.isActive).to.be.true;
    });

    it("Should revert if trying to marry self", async function () {
      const { marriageRegistry, addr1 } = await loadFixture(deployMarriageFixture);
      await expect(marriageRegistry.connect(addr1).requestMarriage(addr1.address))
        .to.be.revertedWith("Cannot marry yourself.");
    });

    it("Should revert if already married", async function () {
      const { marriageRegistry, addr1, addr2, addr3 } = await loadFixture(deployMarriageFixture);
      
      await marriageRegistry.connect(addr1).requestMarriage(addr2.address);
      await marriageRegistry.connect(addr2).acceptMarriage(addr1.address);

      await expect(marriageRegistry.connect(addr1).requestMarriage(addr3.address))
        .to.be.revertedWith("Caller is already married.");
    });
  });

  describe("2. Joint Funds (Deposit & Withdrawal)", function () {
    async function setupMarriedCouple() {
      const { marriageRegistry, addr1, addr2, addr3 } = await loadFixture(deployMarriageFixture);
      await marriageRegistry.connect(addr1).requestMarriage(addr2.address);
      await marriageRegistry.connect(addr2).acceptMarriage(addr1.address);
      return { marriageRegistry, addr1, addr2, addr3 };
    }

    it("Should allow depositing joint funds", async function () {
      const { marriageRegistry, addr1 } = await setupMarriedCouple();
      
      const depositAmount = ethers.parseEther("1.0");
      
      await expect(marriageRegistry.connect(addr1).depositJointFunds({ value: depositAmount }))
        .to.emit(marriageRegistry, "JointFundsDeposited");

      const balance = await marriageRegistry.connect(addr1).getJointBalance();
      expect(balance).to.equal(depositAmount);
    });

    it("Should execute withdrawal only after confirmation", async function () {
      const { marriageRegistry, addr1, addr2, addr3 } = await setupMarriedCouple();
      
      await marriageRegistry.connect(addr1).depositJointFunds({ value: ethers.parseEther("2.0") });

      const withdrawAmount = ethers.parseEther("1.0");
      await marriageRegistry.connect(addr1).requestWithdrawal(withdrawAmount, addr3.address);

      await expect(marriageRegistry.connect(addr1).confirmWithdrawal())
        .to.be.revertedWith("Requester cannot confirm their own withdrawal request.");

      await expect(marriageRegistry.connect(addr2).confirmWithdrawal())
        .to.changeEtherBalances(
          [marriageRegistry, addr3],
          [-withdrawAmount, withdrawAmount]
        );
      
      const remaining = await marriageRegistry.connect(addr1).getJointBalance();
      expect(remaining).to.equal(ethers.parseEther("1.0"));
    });
  });

  describe("3. Child Registration", function () {
    async function setupMarriedCouple() {
      const { marriageRegistry, addr1, addr2 } = await loadFixture(deployMarriageFixture);
      await marriageRegistry.connect(addr1).requestMarriage(addr2.address);
      await marriageRegistry.connect(addr2).acceptMarriage(addr1.address);
      return { marriageRegistry, addr1, addr2 };
    }

    it("Should record a child birth", async function () {
      const { marriageRegistry, addr1, addr2 } = await setupMarriedCouple();
      
      const childNameHash = ethers.keccak256(ethers.toUtf8Bytes("Alice"));
      
      await expect(marriageRegistry.connect(addr1).recordChildBirth(childNameHash))
        .to.emit(marriageRegistry, "ChildRecorded");

      const children = await marriageRegistry.getChildrenList(addr1.address);
      expect(children.length).to.equal(1);
      
      const children2 = await marriageRegistry.getChildrenList(addr2.address);
      expect(children2[0]).to.equal(children[0]);
    });

    it("Should correctly retrieve children by Parent Address and Marriage ID", async function () {
      const { marriageRegistry, addr1, addr2 } = await setupMarriedCouple();
      
      // 1. 先生第一个孩子: "Alice"
      const nameHash1 = ethers.keccak256(ethers.toUtf8Bytes("Alice"));
      await marriageRegistry.connect(addr1).recordChildBirth(nameHash1);

      // 2. 再生第二个孩子: "Bob"
      const nameHash2 = ethers.keccak256(ethers.toUtf8Bytes("Bob"));
      await marriageRegistry.connect(addr1).recordChildBirth(nameHash2);

      // --- 验证 A: 根据父母 Address 查询 ---
      
      // 查父亲的列表
      const parent1List = await marriageRegistry.getChildrenList(addr1.address);
      // 查母亲的列表
      const parent2List = await marriageRegistry.getChildrenList(addr2.address);

      // 断言：两人都应该有 2 个孩子记录
      expect(parent1List.length).to.equal(2);
      expect(parent2List.length).to.equal(2);
      
      // 断言：两人的孩子 ID 列表应该完全一样
      expect(parent1List).to.deep.equal(parent2List);

      // --- 验证 B: 根据 Marriage ID 查询 ---

      // 首先获取这对夫妻的 Marriage ID
      const details = await marriageRegistry.getMarriageDetails(addr1.address);
      const marriageId = details.marriageId;

      // 使用 Marriage ID 查询孩子列表
      const marriageList = await marriageRegistry.getChildrenByMarriageId(marriageId);

      // 断言：应该也是 2 个孩子
      expect(marriageList.length).to.equal(2);
      
      // 断言：通过 MarriageID 查到的列表，应该和通过父母查到的列表一致
      expect(marriageList).to.deep.equal(parent1List);
    });

  });

  describe("4. Divorce & Asset Splitting", function () {
    async function setupMarriedWithFunds() {
      const { marriageRegistry, addr1, addr2 } = await loadFixture(deployMarriageFixture);
      await marriageRegistry.connect(addr1).requestMarriage(addr2.address);
      await marriageRegistry.connect(addr2).acceptMarriage(addr1.address);
      
      await marriageRegistry.connect(addr1).depositJointFunds({ value: ethers.parseEther("10.0") });
      
      return { marriageRegistry, addr1, addr2 };
    }

    it("Should split funds 50/50 upon divorce", async function () {
      const { marriageRegistry, addr1, addr2 } = await setupMarriedWithFunds();

      // 1. Addr1 先发起离婚请求
      await marriageRegistry.connect(addr1).requestDivorce();

      // 预期每人分到的金额 (10 ETH / 2 = 5 ETH)
      const expectedSplit = ethers.parseEther("5.0");

      // --- 🌟 重点修改：手动检查余额 (更稳定) ---
      
      // A. 记录 addr1 (他是接收方，这笔交易不是他发的，所以他不付Gas，余额变化是精确的)
      const balanceBefore = await ethers.provider.getBalance(addr1.address);

      // B. 让 addr2 确认离婚 (验证事件是否触发)
      // 我们只在这里使用 expect 验证事件，避免同时验证余额导致冲突
      await expect(marriageRegistry.connect(addr2).requestDivorce())
        .to.emit(marriageRegistry, "MarriageTerminated");

      // C. 再次获取 addr1 余额
      const balanceAfter = await ethers.provider.getBalance(addr1.address);

      // D. 验证：现在的钱 == 之前的钱 + 分到的 5 ETH
      expect(balanceAfter).to.equal(balanceBefore + expectedSplit);

      // ------------------------------------------

      // 验证状态重置
      expect(await marriageRegistry.isMarriedTo(addr1.address)).to.equal(ethers.ZeroAddress);
    });

    it("Should prevent divorce if withdrawal is pending", async function () {
      const { marriageRegistry, addr1, addr2 } = await setupMarriedWithFunds();

      await marriageRegistry.connect(addr1).requestWithdrawal(ethers.parseEther("1.0"), addr1.address);

      await expect(marriageRegistry.connect(addr1).requestDivorce())
        .to.be.revertedWith("Pending withdrawal request must be cleared before divorce.");
    });
  });
  describe("5. Coverage & Edge Cases (Bonus)", function () {
    
    it("Should return empty details for unmarried users", async function () {
      const { marriageRegistry, addr3 } = await loadFixture(deployMarriageFixture);
      
      const details = await marriageRegistry.getMarriageDetails(addr3.address);
      
      expect(details.partner1).to.equal(ethers.ZeroAddress);
      expect(details.isActive).to.be.false;
    });

    it("Should handle child details query correctly (Success & Failure)", async function () {
      const { marriageRegistry, addr1, addr2 } = await loadFixture(deployMarriageFixture);
      
      await marriageRegistry.connect(addr1).requestMarriage(addr2.address);
      await marriageRegistry.connect(addr2).acceptMarriage(addr1.address);
      
      const nameHash = ethers.keccak256(ethers.toUtf8Bytes("Charlie"));
      const tx = await marriageRegistry.connect(addr1).recordChildBirth(nameHash);
      await tx.wait();
      
      const childrenList = await marriageRegistry.getChildrenList(addr1.address);
      const realChildId = childrenList[0];

      // --- 测试 A: 成功查询 ---
      const details = await marriageRegistry.getChildDetails(realChildId);
      expect(details.birthTime).to.be.gt(0);
      
      // 修复点: 动态判断谁是 parent1 (地址较小的那个)
      const expectedParent1 = addr1.address < addr2.address ? addr1.address : addr2.address;
      expect(details.parent1).to.equal(expectedParent1);

      // --- 测试 B: 失败查询 (覆盖 require 报错语句) ---
      const fakeChildId = ethers.keccak256(ethers.toUtf8Bytes("FakeID"));
      await expect(marriageRegistry.getChildDetails(fakeChildId))
        .to.be.revertedWith("Child ID not found.");
    });

    it("Should verify getJointBalance return value explicitly", async function () {
      const { marriageRegistry, addr1, addr2 } = await loadFixture(deployMarriageFixture);
      
      await marriageRegistry.connect(addr1).requestMarriage(addr2.address);
      await marriageRegistry.connect(addr2).acceptMarriage(addr1.address);
      
      const amount = ethers.parseEther("1.0");
      await marriageRegistry.connect(addr1).depositJointFunds({ value: amount });
      
      // 1. 调用无参数版本: getJointBalance()
      // 这个函数内部有逻辑会自动找到正确的 Key，所以直接调用没问题
      const bal = await marriageRegistry.connect(addr1)["getJointBalance()"](); 
      expect(bal).to.equal(amount);

      // 2. 调用有参数版本: getJointBalance(address) (Helper)
      // ⚠️ 修复点：我们要手动计算出资金到底存在谁名下 (地址较小的那个)
      const storageKey = addr1.address < addr2.address ? addr1.address : addr2.address;
      
      // 使用正确的 Key 去查询
      const balHelper = await marriageRegistry["getJointBalance(address)"](storageKey);
      expect(balHelper).to.equal(amount);
    });
  });
});