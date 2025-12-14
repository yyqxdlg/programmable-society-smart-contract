import hre from "hardhat";

async function main() {
  // 获取合约工厂
  const MarriageRegistry = await hre.ethers.getContractFactory("MarriageRegistry");
  
  // 部署合约
  const marriage = await MarriageRegistry.deploy();

  // 等待部署完成
  await marriage.waitForDeployment();

  console.log("MarriageRegistry deployed to:", await marriage.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});