#!/bin/bash

# FISCO BCOS 多节点网络启动脚本
set -e

echo " 正在启动 FISCO BCOS 4节点网络..."
SCRIPT_DIR=$(cd $(dirname $0);pwd)
NODES_DIR="${SCRIPT_DIR}/../nodes"

# 检查 FISCO BCOS 二进制文件
if ! command -v fisco-bcos &> /dev/null; then
    echo " 错误: 未找到 fisco-bcos 可执行文件"
    echo "请确保 FISCO BCOS 已正确安装并添加到 PATH 环境变量"
    exit 1
fi

# 检查节点配置文件
echo " 检查节点配置文件..."
for i in 0 1 2 3; do
    NODE_DIR="${NODES_DIR}/node${i}"
    
    if [ ! -f "${NODE_DIR}/config.ini" ]; then
        echo " 错误: node${i} 的 config.ini 配置文件不存在"
        exit 1
    fi
    
    if [ ! -f "${NODE_DIR}/genesis.json" ]; then
        echo " 错误: node${i} 的 genesis.json 配置文件不存在"
        exit 1
    fi
    
    if [ ! -f "${NODE_DIR}/conf/nodes.json" ]; then
        echo " 错误: node${i} 的 conf/nodes.json 文件不存在"
        exit 1
    fi
    
    echo " node${i} 配置文件检查通过"
done

# 检查并生成节点密钥
echo " 检查节点密钥..."
for i in 0 1 2 3; do
    NODE_DIR="${NODES_DIR}/node${i}"
    mkdir -p "${NODE_DIR}/conf"
    mkdir -p "${NODE_DIR}/log"
    mkdir -p "${NODE_DIR}/data"
    
    # 如果私钥不存在，生成新的密钥对
    if [ ! -f "${NODE_DIR}/conf/node.pem" ]; then
        echo " 为 node${i} 生成密钥对..."
        openssl genrsa -out "${NODE_DIR}/conf/node.pem" 2048
        openssl rsa -in "${NODE_DIR}/conf/node.pem" -pubout -out "${NODE_DIR}/conf/node.pub"
        
        # 生成节点ID文件
        openssl rsa -in "${NODE_DIR}/conf/node.pem" -text 2>/dev/null | \
        grep -A 100 'priv:' | grep -v '^ ' | tr -d '\n:' | \
        cut -c 3-130 > "${NODE_DIR}/conf/node.nodeid"
        
        echo " node${i} 密钥生成完成"
    else
        echo " node${i} 密钥已存在"
    fi
done

# 更新全局节点列表文件
echo " 更新节点网络配置..."
NODES_JSON="["
for i in 0 1 2 3; do
    NODE_ID=$(cat "${NODES_DIR}/node${i}/conf/node.nodeid" | head -1)
    PORT=$((30300 + i))
    
    if [ $i -ne 0 ]; then
        NODES_JSON="${NODES_JSON},"
    fi
    NODES_JSON="${NODES_JSON}{\"NodeID\":\"${NODE_ID}\",\"IP\":\"127.0.0.1\",\"Port\":${PORT}}"
done
NODES_JSON="${NODES_JSON}]"

echo "${NODES_JSON}" > "${NODES_DIR}/nodes.json"

# 复制节点列表到每个节点
for i in 0 1 2 3; do
    cp "${NODES_DIR}/nodes.json" "${NODES_DIR}/node${i}/conf/nodes.json"
done

echo " 节点网络配置更新完成"

# 启动所有节点
echo " 启动区块链节点..."
STARTED_NODES=0
for i in 0 1 2 3; do
    NODE_DIR="${NODES_DIR}/node${i}"
    cd "${NODE_DIR}"
    
    # 检查节点是否已经在运行
    if [ -f "log/pid.txt" ] && ps -p $(cat "log/pid.txt") > /dev/null 2>&1; then
        echo "  node${i} 已经在运行 (PID: $(cat log/pid.txt))"
        STARTED_NODES=$((STARTED_NODES + 1))
        continue
    fi
    
    echo "启动 node${i}..."
    nohup fisco-bcos --config config.ini --genesis genesis.json > log/fisco-bcos.log 2>&1 &
    
    # 记录进程ID
    echo $! > log/pid.txt
    STARTED_NODES=$((STARTED_NODES + 1))
    echo " node${i} 启动成功 (PID: $!)"
done

# 等待节点启动完成
echo "⏳ 等待节点启动完成..."
sleep 8

# 检查节点状态
echo " 检查节点状态..."
HEALTHY_NODES=0
for i in 0 1 2 3; do
    RPC_PORT=$((8545 + i))
    NODE_DIR="${NODES_DIR}/node${i}"
    
    # 检查进程是否运行
    if [ ! -f "${NODE_DIR}/log/pid.txt" ] || ! ps -p $(cat "${NODE_DIR}/log/pid.txt") > /dev/null 2>&1; then
        echo " node${i} 进程未运行"
        continue
    fi
    
    # 检查RPC服务
    if curl -s -X POST --data '{"jsonrpc":"2.0","method":"getClientVersion","params":[],"id":1}' \
        "http://127.0.0.1:${RPC_PORT}" > /dev/null 2>&1; then
        echo " node${i} RPC服务正常 (端口: ${RPC_PORT})"
        HEALTHY_NODES=$((HEALTHY_NODES + 1))
        
        # 获取区块高度
        BLOCK_NUMBER=$(curl -s -X POST --data '{"jsonrpc":"2.0","method":"getBlockNumber","params":["group0"],"id":1}' \
            "http://127.0.0.1:${RPC_PORT}" | grep -o '"result":"[^"]*' | cut -d'"' -f4)
        echo "   📦 区块高度: ${BLOCK_NUMBER}"
    else
        echo " node${i} RPC服务异常"
    fi
done

echo ""
echo " FISCO BCOS 多节点网络启动完成"
echo "========================================"
echo " 节点状态: ${HEALTHY_NODES}/4 个节点正常运行"
echo " RPC 端点:"
echo "   - node0: http://127.0.0.1:8545"
echo "   - node1: http://127.0.0.1:8546" 
echo "   - node2: http://127.0.0.1:8547"
echo "   - node3: http://127.0.0.1:8548"
echo " P2P 网络: 127.0.0.1:30300-30303"
echo ""
echo " 使用 './check_network.sh' 检查网络状态"
echo " 使用 './stop_all_nodes.sh' 停止所有节点"