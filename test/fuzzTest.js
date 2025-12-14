import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import hre from "hardhat";

const { ethers } = hre;

describe("MarriageRegistry Fuzzing", function () {
  
  // 部署基本的夫妻环境
  async function deployFuzzFixture() {
    const [owner, addr1, addr2] = await ethers.getSigners();
    const MarriageRegistry = await ethers.getContractFactory("MarriageRegistry");
    const marriageRegistry = await MarriageRegistry.deploy();

    // 先让他们结婚
    await marriageRegistry.connect(addr1).requestMarriage(addr2.address);
    await marriageRegistry.connect(addr2).acceptMarriage(addr1.address);

    return { marriageRegistry, addr1, addr2 };
  }

  it("FUZZ: Should maintain balance invariant over 50 random deposits", async function () {
    const { marriageRegistry, addr1 } = await loadFixture(deployFuzzFixture);

    let trackedProtocolBalance = 0n; // 本地记账 (BigInt)

    // --- 模糊测试循环：运行 50 次随机操作 ---
    for (let i = 0; i < 50; i++) {
      
      // 1. 生成一个随机金额 (0.01 ETH ~ 5.0 ETH)
      // Math.random() 生成 0-1 的小数
      const randomEth = (Math.random() * 5).toFixed(4); 
      const depositAmount = ethers.parseEther(randomEth.toString());

      if (depositAmount === 0n) continue;

      // 2. 执行存款
      // console.log(`Run ${i}: Depositing ${randomEth} ETH...`); // 演示时可以取消注释这行，效果很酷
      await marriageRegistry.connect(addr1).depositJointFunds({ value: depositAmount });

      // 3. 更新本地账本
      trackedProtocolBalance += depositAmount;

      // 4. 检查不变量 (Invariant Check)
      // 核心逻辑：无论存多少次，合约显示的余额必须等于我们要存的总额
      const actualContractBalance = await marriageRegistry.connect(addr1).getJointBalance();
      
      expect(actualContractBalance).to.equal(trackedProtocolBalance);
    }
  });
});