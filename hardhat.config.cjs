// 1. 引入 Ethers 插件 (用于与合约交互)
require("@nomicfoundation/hardhat-ethers");

// 2. 引入 Chai Matchers (用于 expect(...).to.emit 等断言)
require("@nomicfoundation/hardhat-chai-matchers");
require("solidity-coverage");
/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: "0.8.18",
  networks: {
    hardhat: {
      chainId: 31337
    },
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337
    }
  }
};