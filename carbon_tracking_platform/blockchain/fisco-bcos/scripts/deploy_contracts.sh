#!/bin/bash

# 智能合约部署脚本
set -e

echo " 开始部署智能合约..."
SCRIPT_DIR=$(cd $(dirname $0);pwd)
CONTRACTS_DIR="${SCRIPT_DIR}/../../contracts"
BUILD_DIR="${CONTRACTS_DIR}/build"
NODE_RPC_URL="http://127.0.0.1:8545"

# 检查合约目录
if [ ! -d "${CONTRACTS_DIR}" ]; then
    echo " 错误: 合约目录不存在 ${CONTRACTS_DIR}"
    exit 1
fi

# 检查节点RPC是否可用
echo " 检查区块链节点连接..."
if ! curl -s -X POST --data '{"jsonrpc":"2.0","method":"getBlockNumber","params":["group0"],"id":1}' \
    "${NODE_RPC_URL}" > /dev/null 2>&1; then
    echo " 错误: 区块链节点RPC服务未就绪"
    echo "请先运行 './start_all_nodes.sh' 启动区块链节点"
    exit 1
fi

echo " 区块链节点连接正常"

# 检查solc编译器
if ! command -v solc &> /dev/null; then
    echo " 错误: 未找到 solc 编译器"
    echo "请安装 solc:"
    echo "  Ubuntu: sudo apt-get install solc"
    echo "  macOS:  brew install solidity"
    echo "  或从 https://github.com/ethereum/solidity/releases 下载"
    exit 1
fi

echo " solc 编译器版本: $(solc --version | head -1)"

# 创建编译输出目录
mkdir -p "${BUILD_DIR}"

# 编译合约
echo ""
echo "  编译智能合约..."
COMPILED_COUNT=0
for contract_path in "${CONTRACTS_DIR}"/*.sol; do
    if [ -f "${contract_path}" ]; then
        contract_file=$(basename "${contract_path}")
        contract_name="${contract_file%.sol}"
        
        echo "编译 ${contract_file}..."
        
        # 编译合约
        if solc --bin --abi --overwrite --optimize --optimize-runs 200 \
            -o "${BUILD_DIR}" "${contract_path}" 2>/dev/null; then
            
            # 检查编译输出
            if [ -f "${BUILD_DIR}/${contract_name}.bin" ] && [ -f "${BUILD_DIR}/${contract_name}.abi" ]; then
                echo " ${contract_name} 编译成功"
                COMPILED_COUNT=$((COMPILED_COUNT + 1))
                
                # 显示合约信息
                BIN_SIZE=$(wc -c < "${BUILD_DIR}/${contract_name}.bin")
                ABI_SIZE=$(wc -c < "${BUILD_DIR}/${contract_name}.abi")
                echo "    字节码: ${BIN_SIZE} bytes"
                echo "    ABI: ${ABI_SIZE} bytes"
            else
                echo " ${contract_name} 编译输出文件缺失"
            fi
        else
            echo " ${contract_name} 编译失败"
        fi
    fi
done

echo ""
echo " 合约编译完成"
echo " 编译输出位于: ${BUILD_DIR}"

# 部署说明
echo ""
echo "========================================"
echo " 合约部署说明"
echo "========================================"
echo ""
echo "要部署合约到 FISCO BCOS 网络，请执行以下步骤:"
echo ""
echo "1. 下载 FISCO BCOS 控制台:"
echo "   curl -LO https://github.com/FISCO-BCOS/console/releases/download/v3.0.0/download_console.sh"
echo "   bash download_console.sh"
echo ""
echo "2. 配置控制台连接:"
echo "   编辑 console/conf/applicationContext.xml，设置RPC地址:"
echo "   <property name=\"rpcUrl\" value=\"http://127.0.0.1:8545\" />"
echo ""
echo "3. 部署合约 (在控制台目录中执行):"
echo "   bash start.sh"
echo ""
echo "4. 在控制台中使用以下命令部署合约:"
echo "   deploy CarbonToken"
echo "   deploy CarbonTrading"
echo "   deploy CarbonFootprint"
echo ""
echo "5. 记录合约地址，用于后续应用集成"
echo ""
echo " 提示: 确保区块链节点正在运行且同步完成"

# 显示编译的合约列表
echo ""
echo " 已编译合约列表:"
for contract_path in "${CONTRACTS_DIR}"/*.sol; do
    if [ -f "${contract_path}" ]; then
        contract_file=$(basename "${contract_path}")
        echo "   - ${contract_file}"
    fi
done

echo ""
echo " 智能合约准备就绪，可以开始部署"