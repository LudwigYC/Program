#!/bin/bash

# FISCO BCOS 网络状态检查脚本
set -e

echo " 检查 FISCO BCOS 网络状态..."
SCRIPT_DIR=$(cd $(dirname $0);pwd)
NODES_DIR="${SCRIPT_DIR}/../nodes"

TOTAL_NODES=0
ACTIVE_NODES=0
CONSENSUS_NODES=0
SYNCED_NODES=0

# 获取参考区块高度（以node0为准）
REFERENCE_BLOCK=0
if curl -s -X POST --data '{"jsonrpc":"2.0","method":"getBlockNumber","params":["group0"],"id":1}' \
    "http://127.0.0.1:8545" > /dev/null 2>&1; then
    REFERENCE_BLOCK=$(curl -s -X POST --data '{"jsonrpc":"2.0","method":"getBlockNumber","params":["group0"],"id":1}' \
        "http://127.0.0.1:8545" | grep -o '"result":"[^"]*' | cut -d'"' -f4)
    REFERENCE_BLOCK=${REFERENCE_BLOCK:-0}
fi

for i in 0 1 2 3; do
    TOTAL_NODES=$((TOTAL_NODES + 1))
    RPC_PORT=$((8545 + i))
    NODE_DIR="${NODES_DIR}/node${i}"
    
    echo ""
    echo "=== node${i} (端口: ${RPC_PORT}) ==="
    
    # 检查节点进程
    PID_FILE="${NODE_DIR}/log/pid.txt"
    if [ -f "${PID_FILE}" ] && ps -p $(cat "${PID_FILE}") > /dev/null 2>&1; then
        echo " 进程状态: 运行中 (PID: $(cat ${PID_FILE}))"
        
        # 检查RPC服务
        if curl -s -X POST --data '{"jsonrpc":"2.0","method":"getClientVersion","params":[],"id":1}' \
            "http://127.0.0.1:${RPC_PORT}" > /dev/null 2>&1; then
            ACTIVE_NODES=$((ACTIVE_NODES + 1))
            echo " RPC服务: 正常"
            
            # 获取节点版本
            VERSION_JSON=$(curl -s -X POST --data '{"jsonrpc":"2.0","method":"getClientVersion","params":[],"id":1}' \
                "http://127.0.0.1:${RPC_PORT}")
            VERSION=$(echo "$VERSION_JSON" | grep -o '"FISCO-BCOS":[^,]*' | cut -d'"' -f4)
            echo " 节点版本: ${VERSION:-未知}"
            
            # 获取节点状态
            NODE_STATUS=$(curl -s -X POST --data '{"jsonrpc":"2.0","method":"getNodeStatus","params":["group0"],"id":1}' \
                "http://127.0.0.1:${RPC_PORT}")
            
            # 检查是否为共识节点
            if echo "$NODE_STATUS" | grep -q '"isConsensusNode":true'; then
                CONSENSUS_NODES=$((CONSENSUS_NODES + 1))
                echo " 节点类型: 共识节点"
            else
                echo " 节点类型: 观察节点"
            fi
            
            # 获取区块高度
            BLOCK_NUMBER=$(curl -s -X POST --data '{"jsonrpc":"2.0","method":"getBlockNumber","params":["group0"],"id":1}' \
                "http://127.0.0.1:${RPC_PORT}" | grep -o '"result":"[^"]*' | cut -d'"' -f4)
            BLOCK_NUMBER=${BLOCK_NUMBER:-0}
            echo " 区块高度: ${BLOCK_NUMBER}"
            
            # 检查区块同步状态
            if [ $REFERENCE_BLOCK -gt 0 ] && [ $BLOCK_NUMBER -ge $((REFERENCE_BLOCK - 1)) ]; then
                SYNCED_NODES=$((SYNCED_NODES + 1))
                echo " 同步状态: 已同步"
            else
                echo " 同步状态: 同步中"
            fi
            
            # 获取PBFT视图
            PBFT_VIEW=$(echo "$NODE_STATUS" | grep -o '"currentView":[^,]*' | cut -d':' -f2)
            echo "  PBFT视图: ${PBFT_VIEW}"
            
        else
            echo " RPC服务: 异常"
        fi
    else
        echo " 进程状态: 未运行"
    fi
done

echo ""
echo "========================================"
echo " 网络状态摘要"
echo "========================================"
echo "总节点数: ${TOTAL_NODES}"
echo "活跃节点: ${ACTIVE_NODES}"
echo "共识节点: ${CONSENSUS_NODES}"
echo "已同步节点: ${SYNCED_NODES}"

# 网络健康评估
if [ $ACTIVE_NODES -eq $TOTAL_NODES ]; then
    echo " 网络状态: 健康"
elif [ $ACTIVE_NODES -ge 3 ]; then
    echo "  网络状态: 良好 (可容错1个节点)"
elif [ $ACTIVE_NODES -ge 2 ]; then
    echo "  网络状态: 警告 (最低共识要求)"
else
    echo " 网络状态: 异常 (无法达成共识)"
fi

# 共识状态评估
if [ $CONSENSUS_NODES -ge 3 ]; then
    echo " 共识状态: 稳定"
elif [ $CONSENSUS_NODES -ge 2 ]; then
    echo "  共识状态: 正常"
else
    echo " 共识状态: 异常"
fi