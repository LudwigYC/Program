#!/bin/bash

# FISCO BCOS 多节点网络停止脚本
set -e

echo " 正在停止 FISCO BCOS 多节点网络..."
SCRIPT_DIR=$(cd $(dirname $0);pwd)
NODES_DIR="${SCRIPT_DIR}/../nodes"

STOPPED_NODES=0
for i in 0 1 2 3; do
    NODE_DIR="${NODES_DIR}/node${i}"
    PID_FILE="${NODE_DIR}/log/pid.txt"
    
    if [ -f "${PID_FILE}" ]; then
        PID=$(cat "${PID_FILE}")
        if ps -p $PID > /dev/null 2>&1; then
            echo "停止 node${i} (PID: $PID)..."
            kill $PID
            
            # 等待进程结束
            for wait_time in {1..10}; do
                if ! ps -p $PID > /dev/null 2>&1; then
                    break
                fi
                sleep 1
            done
            
            # 如果进程还在运行，强制杀死
            if ps -p $PID > /dev/null 2>&1; then
                echo "强制停止 node${i}..."
                kill -9 $PID
            fi
            
            rm -f "${PID_FILE}"
            echo " node${i} 已停止"
            STOPPED_NODES=$((STOPPED_NODES + 1))
        else
            echo "⚠️  node${i} 进程不存在 (PID: $PID)"
            rm -f "${PID_FILE}"
        fi
    else
        echo "⚠️  node${i} 的PID文件不存在"
    fi
done

# 清理可能的残留进程
PIDS=$(ps aux | grep fisco-bcos | grep -v grep | awk '{print $2}' | xargs)
if [ -n "$PIDS" ]; then
    echo "清理残留进程: $PIDS"
    kill -9 $PIDS 2>/dev/null || true
fi

echo ""
echo " FISCO BCOS 网络停止完成"
echo "已停止节点: ${STOPPED_NODES}/4"