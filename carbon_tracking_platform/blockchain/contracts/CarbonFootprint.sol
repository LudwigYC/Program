// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @title 碳足迹合约
 * @dev 记录企业、个人的碳足迹数据，计算碳排放量
 */
contract CarbonFootprint {
    address public owner;
    CarbonToken public carbonToken;
    
    // 碳排放类型枚举
    enum EmissionType {
        Transportation,  // 交通运输
        Energy,         // 能源消耗
        Manufacturing,  // 生产制造
        Agriculture,    // 农业生产
        Construction,   // 建筑施工
        Other           // 其他
    }
    
    // 碳足迹记录结构
    struct FootprintRecord {
        uint256 id;
        address entity;         // 记录所属实体
        EmissionType etype;     // 排放类型
        uint256 amount;         // 排放量（吨CO2）
        string description;     // 描述
        uint256 timestamp;      // 记录时间
        string location;        // 地理位置
        bool verified;          // 是否已验证
        address verifier;       // 验证人
    }
    
    // 实体碳足迹汇总
    struct EntityFootprint {
        address entity;
        uint256 totalEmissions; // 总排放量
        uint256 lastUpdated;    // 最后更新时间
        uint256 recordCount;    // 记录数量
        mapping(EmissionType => uint256) emissionsByType;
    }
    
    uint256 public recordCounter;
    mapping(uint256 => FootprintRecord) public records;
    mapping(address => EntityFootprint) public entityFootprints;
    mapping(address => uint256[]) public entityRecords;
    mapping(address => bool) public verifiers;
    
    // 事件定义
    event FootprintRecorded(
        uint256 indexed recordId,
        address indexed entity,
        EmissionType etype,
        uint256 amount,
        string description,
        uint256 timestamp
    );
    
    event FootprintVerified(
        uint256 indexed recordId,
        address indexed verifier,
        uint256 timestamp
    );
    
    event VerifierAdded(address indexed verifier);
    event VerifierRemoved(address indexed verifier);
    
    modifier onlyOwner() {
        require(msg.sender == owner, "CarbonFootprint: caller is not owner");
        _;
    }
    
    modifier onlyVerifier() {
        require(verifiers[msg.sender], "CarbonFootprint: caller is not verifier");
        _;
    }
    
    modifier validRecord(uint256 recordId) {
        require(recordId > 0 && recordId <= recordCounter, "CarbonFootprint: invalid record ID");
        _;
    }
    
    constructor(address _carbonToken) {
        owner = msg.sender;
        carbonToken = CarbonToken(_carbonToken);
        recordCounter = 0;
        
        // 默认将合约部署者设为验证人
        verifiers[msg.sender] = true;
        emit VerifierAdded(msg.sender);
    }
    
    /**
     * @dev 记录碳足迹
     */
    function recordFootprint(
        EmissionType etype,
        uint256 amount,
        string memory description,
        string memory location
    ) external returns (uint256) {
        require(amount > 0, "CarbonFootprint: amount must be greater than zero");
        require(bytes(description).length > 0, "CarbonFootprint: description cannot be empty");
        
        recordCounter++;
        
        FootprintRecord memory newRecord = FootprintRecord({
            id: recordCounter,
            entity: msg.sender,
            etype: etype,
            amount: amount,
            description: description,
            timestamp: block.timestamp,
            location: location,
            verified: false,
            verifier: address(0)
        });
        
        records[recordCounter] = newRecord;
        entityRecords[msg.sender].push(recordCounter);
        
        // 更新实体碳足迹汇总
        _updateEntityFootprint(msg.sender, etype, amount);
        
        emit FootprintRecorded(
            recordCounter,
            msg.sender,
            etype,
            amount,
            description,
            block.timestamp
        );
        
        return recordCounter;
    }
    
    /**
     * @dev 验证碳足迹记录
     */
    function verifyRecord(uint256 recordId) external onlyVerifier validRecord(recordId) {
        FootprintRecord storage record = records[recordId];
        
        require(!record.verified, "CarbonFootprint: record already verified");
        
        record.verified = true;
        record.verifier = msg.sender;
        
        emit FootprintVerified(recordId, msg.sender, block.timestamp);
    }
    
    /**
     * @dev 获取实体所有碳足迹记录
     */
    function getEntityRecords(address entity) external view returns (uint256[] memory) {
        return entityRecords[entity];
    }
    
    /**
     * @dev 获取实体碳足迹汇总
     */
    function getEntitySummary(address entity) external view returns (
        uint256 totalEmissions,
        uint256 lastUpdated,
        uint256 recordCount,
        uint256[6] memory emissionsByType
    ) {
        EntityFootprint storage footprint = entityFootprints[entity];
        totalEmissions = footprint.totalEmissions;
        lastUpdated = footprint.lastUpdated;
        recordCount = footprint.recordCount;
        
        // 将mapping转换为数组返回
        for (uint8 i = 0; i < 6; i++) {
            emissionsByType[i] = footprint.emissionsByType[EmissionType(i)];
        }
    }
    
    /**
     * @dev 计算碳足迹评级
     */
    function calculateCarbonRating(address entity) external view returns (string memory) {
        EntityFootprint storage footprint = entityFootprints[entity];
        
        if (footprint.totalEmissions == 0) {
            return "A+"; // 无排放
        } else if (footprint.totalEmissions <= 100) {
            return "A";  // 优秀
        } else if (footprint.totalEmissions <= 500) {
            return "B";  // 良好
        } else if (footprint.totalEmissions <= 1000) {
            return "C";  // 一般
        } else if (footprint.totalEmissions <= 5000) {
            return "D";  // 较差
        } else {
            return "E";  // 很差
        }
    }
    
    /**
     * @dev 内部更新实体碳足迹汇总
     */
    function _updateEntityFootprint(address entity, EmissionType etype, uint256 amount) internal {
        EntityFootprint storage footprint = entityFootprints[entity];
        
        footprint.entity = entity;
        footprint.totalEmissions += amount;
        footprint.lastUpdated = block.timestamp;
        footprint.recordCount += 1;
        footprint.emissionsByType[etype] += amount;
    }
    
    /**
     * @dev 添加验证人
     */
    function addVerifier(address verifier) external onlyOwner {
        require(verifier != address(0), "CarbonFootprint: verifier is zero address");
        require(!verifiers[verifier], "CarbonFootprint: verifier already exists");
        
        verifiers[verifier] = true;
        emit VerifierAdded(verifier);
    }
    
    /**
     * @dev 移除验证人
     */
    function removeVerifier(address verifier) external onlyOwner {
        require(verifiers[verifier], "CarbonFootprint: verifier does not exist");
        
        verifiers[verifier] = false;
        emit VerifierRemoved(verifier);
    }
    
    /**
     * @dev 获取记录详情
     */
    function getRecord(uint256 recordId) external view validRecord(recordId) returns (FootprintRecord memory) {
        return records[recordId];
    }
    
    /**
     * @dev 转移合约所有权
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "CarbonFootprint: new owner is zero address");
        owner = newOwner;
    }
    
    /**
     * @dev 检查地址是否为验证人
     */
    function isVerifier(address account) external view returns (bool) {
        return verifiers[account];
    }
}