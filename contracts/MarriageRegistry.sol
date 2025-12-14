// SPDX-License-Identifier: MIT
pragma solidity ^0.8.18;

contract MarriageRegistry {

    // ----------------------------------------------------
    // I. Data Structures (Structs)
    // ----------------------------------------------------

    struct MarriageData {
        address partner1;     // Primary address (used for indexing)
        address partner2;     // Spouse's address
        uint256 timestamp;    // Registration time
        bool isActive;        // Current status (active/terminated)
        bytes32 marriageId;   // Unique ID for this marriage instance
    }

    struct WithdrawalRequest {
        address recipient;    // Address to receive funds
        uint256 amount;       // Amount requested
        address requester;    // Address that initiated the request
    }

    struct ChildData {
        bytes32 childId;      // Unique hash ID for the child record
        uint256 birthTime;    // Time of record submission
        address parent1;
        address parent2;
        bytes32 marriageId; // Binds the record to a specific marriage instance
    }

    // ----------------------------------------------------
    // II. State Variables
    // ----------------------------------------------------

    mapping(address => address) public isMarriedTo;
    mapping(address => MarriageData) public marriageRecords;
    
    // NOTE: Changed visibility to 'public' for external testing/reading (getJointBalance not needed otherwise)
    mapping(address => uint256) private jointBalance; 
    mapping(address => WithdrawalRequest) private withdrawalRequests;
    mapping(address => bool) private divorceRequested;
    mapping(bytes32 => ChildData) private childRegistry;
    mapping(address => bytes32[]) private childrenByParent;
    mapping(bytes32 => bytes32[]) private childrenByMarriageId;
    

    // Public getter for private jointBalance, used in tests
    function getJointBalance(address _key) public view returns (uint256) {
        return jointBalance[_key];
    }


    // ----------------------------------------------------
    // III. Events
    // ----------------------------------------------------

    event MarriageRegistered(address indexed partner1, address indexed partner2, uint256 timestamp);
    event MarriageTerminated(address indexed partner1, address indexed partner2, uint256 timestamp);
    event JointFundsDeposited(address indexed partner1, address indexed partner2, uint256 amount);
    event FundsWithdrawn(address indexed partner1, address indexed partner2, address recipient, uint256 amount);
    event ChildRecorded(bytes32 indexed childId, address indexed parent1, address indexed parent2);


    // ----------------------------------------------------
    // IV. Modifiers
    // ----------------------------------------------------

    modifier isMarried() {
        require(isMarriedTo[msg.sender] != address(0), "Caller is not currently married.");
        _;
    }

    // ----------------------------------------------------
    // V. Functions
    // ----------------------------------------------------

    // 1. Marriage Registration - Step 1: Request
    function requestMarriage(address _partner2) public {
        require(msg.sender != _partner2, "Cannot marry yourself.");
        require(isMarriedTo[msg.sender] == address(0), "Caller is already married.");
        require(isMarriedTo[_partner2] == address(0), "Partner is already married.");

        address partner1 = msg.sender < _partner2 ? msg.sender : _partner2;
        // The temporary stored partner2 must be the *other* person's original address.
        // We use the address NOT chosen as partner1 as the temporary spouse.
        address tempPartner2 = partner1 == msg.sender ? _partner2 : msg.sender;

        marriageRecords[partner1] = MarriageData({
            partner1: partner1,
            partner2: tempPartner2, // Store the other person's address
            timestamp: 0,
            isActive: false,
            marriageId: 0
        });
    }

    // 1. Marriage Registration - Step 2: Accept
    function acceptMarriage(address _partner1) public {
        require(msg.sender != _partner1, "Cannot accept request from yourself.");
        require(isMarriedTo[msg.sender] == address(0), "Caller is already married.");

        address partner1Key = _partner1 < msg.sender ? _partner1 : msg.sender;
        
        require(marriageRecords[partner1Key].timestamp == 0, "No pending request or request already accepted.");
        
        // Verification logic (must be one party, and the recorded spouse must match the other party)
        bool requestValid = (partner1Key == _partner1 && marriageRecords[partner1Key].partner2 == msg.sender) ||
                             (partner1Key == msg.sender && marriageRecords[partner1Key].partner2 == _partner1);
        
        require(requestValid, "Invalid marriage request or mismatched partners.");

        // Update state
        isMarriedTo[_partner1] = msg.sender;
        isMarriedTo[msg.sender] = _partner1;
        
        bytes32 marriageInstanceId = keccak256(abi.encodePacked(partner1Key, block.timestamp));

        // Update detail record
        // partner2 should be the *larger* address
        address finalPartner2 = partner1Key == _partner1 ? msg.sender : _partner1;
        
        marriageRecords[partner1Key].partner2 = finalPartner2;
        marriageRecords[partner1Key].timestamp = block.timestamp;
        marriageRecords[partner1Key].isActive = true;
        marriageRecords[partner1Key].marriageId = marriageInstanceId; 
        
        emit MarriageRegistered(partner1Key, finalPartner2, block.timestamp);
    }
    
    // 2. Status Query
    function getMarriageDetails(address _addr) 
        public 
        view 
        returns (
            address partner1, 
            address partner2, 
            uint256 timestamp, 
            bool isActive,
            bytes32 marriageId
        ) 
    {
        address spouse = isMarriedTo[_addr];

        if (spouse == address(0)) {
            return (address(0), address(0), 0, false, 0);
        }

        address partner1Key = _addr < spouse ? _addr : spouse;
        MarriageData memory record = marriageRecords[partner1Key];

        return (
            record.partner1,
            record.partner2,
            record.timestamp,
            record.isActive,
            record.marriageId
        );
    }

    // 3. Divorce - Step 12: Request and accept
    function requestDivorce() public isMarried {
        address spouse = isMarriedTo[msg.sender];
        address partner1Key = msg.sender < spouse ? msg.sender : spouse;
        
        require(withdrawalRequests[partner1Key].amount == 0, "Pending withdrawal request must be cleared before divorce.");

        if (divorceRequested[spouse] == true) {
            _finalizeDivorce(msg.sender, spouse, partner1Key);
        } else {
            divorceRequested[msg.sender] = true;
        }
    }
    
    // 3. Divorce - Step 3: Internal Finalization
    function _finalizeDivorce(address _p1, address _p2, address /*_key*/) private {
        
        address partner1Key = _p1 < _p2 ? _p1 : _p2; 
        
        // 1. Asset Distribution: 50/50 split
        uint256 balance = jointBalance[partner1Key];
        if (balance > 0) {
            uint256 half = balance / 2;
            
            (bool success1, ) = payable(_p1).call{value: half}("");
            (bool success2, ) = payable(_p2).call{value: half}("");
            
            require(success1 && success2, "Asset distribution failed.");
            
            jointBalance[partner1Key] -= half * 2;
        }

        // 2. Clear State
        isMarriedTo[_p1] = address(0);
        isMarriedTo[_p2] = address(0);
        
        marriageRecords[partner1Key].isActive = false;

        delete divorceRequested[_p1];
        delete divorceRequested[_p2];
        
        // Final Partner 2 is the larger address
        address finalPartner2 = partner1Key == _p1 ? _p2 : _p1;

        // 3. Emit Event
        emit MarriageTerminated(partner1Key, finalPartner2, block.timestamp);
    }
    
    // 4. Asset Deposit
    function depositJointFunds() public payable isMarried {
        address spouse = isMarriedTo[msg.sender];
        address partner1Key = msg.sender < spouse ? msg.sender : spouse;
        
        require(marriageRecords[partner1Key].isActive == true, "Marriage record not active.");
        
        jointBalance[partner1Key] += msg.value;
        
        emit JointFundsDeposited(partner1Key, spouse, msg.value);
    }
    
    // 4. Asset Query (Public Getter)
    function getJointBalance() public view isMarried returns (uint256) {
        address spouse = isMarriedTo[msg.sender];
        address partner1Key = msg.sender < spouse ? msg.sender : spouse;
        return jointBalance[partner1Key];
    }
    
    // 5. Withdrawal - Step 1: Request
    function requestWithdrawal(uint256 _amount, address _recipient) public isMarried {
        address spouse = isMarriedTo[msg.sender];
        address partner1Key = msg.sender < spouse ? msg.sender : spouse;

        require(_amount > 0, "Amount must be greater than zero.");
        require(jointBalance[partner1Key] >= _amount, "Insufficient joint funds.");
        require(withdrawalRequests[partner1Key].amount == 0, "A withdrawal request is already pending.");

        withdrawalRequests[partner1Key] = WithdrawalRequest({
            recipient: _recipient,
            amount: _amount,
            requester: msg.sender
        });
    }
    
    // 5. Withdrawal - Step 2: Confirm
    function confirmWithdrawal() public isMarried {
        address spouse = isMarriedTo[msg.sender];
        address partner1Key = msg.sender < spouse ? msg.sender : spouse;
        
        WithdrawalRequest memory req = withdrawalRequests[partner1Key];
        
        require(req.amount > 0, "No pending withdrawal request to confirm.");
        require(msg.sender != req.requester, "Requester cannot confirm their own withdrawal request.");

        uint256 amount = req.amount; 
        address recipient = req.recipient;

        jointBalance[partner1Key] -= amount; 
        
        (bool success, ) = payable(recipient).call{value: amount}("");
        
        require(success, "Funds transfer failed. Reverting transaction.");

        delete withdrawalRequests[partner1Key];
        
        emit FundsWithdrawn(partner1Key, spouse, recipient, amount);
    }
    
    // 6. Record Child Event
    function recordChildBirth(bytes32 _nameHash) public isMarried {
        address spouse = isMarriedTo[msg.sender];
        address partner1Key = msg.sender < spouse ? msg.sender : spouse; 
        
        // Use the spouse address directly, not re-read from the mapping.
        // We know spouse is the other partner.
        
        bytes32 currentMarriageId = marriageRecords[partner1Key].marriageId; 
        require(currentMarriageId != bytes32(0), "Marriage ID not set for active marriage.");
        require(marriageRecords[partner1Key].isActive == true, "Marriage record not active.");
        
        // partner2 is the larger address. We use the stored spouse which is the larger address.
        address partner2 = partner1Key == msg.sender ? spouse : msg.sender; 
        
        bytes32 childId = keccak256(abi.encodePacked(_nameHash, block.timestamp, partner1Key, spouse));

        require(childRegistry[childId].birthTime == 0, "Child record already exists with this ID.");

        // Store child data
        childRegistry[childId] = ChildData({
            childId: childId,
            birthTime: block.timestamp,
            parent1: partner1Key, 
            parent2: partner2, // Store the larger address correctly
            marriageId: currentMarriageId 
        });
        
        // Add to lists
        childrenByParent[partner1Key].push(childId); 
        childrenByParent[partner2].push(childId); 
        childrenByMarriageId[currentMarriageId].push(childId); 
        
        emit ChildRecorded(childId, partner1Key, partner2);
    }

    // 6. Child List Query by Parent
    function getChildrenList(address _addr) public view returns (bytes32[] memory) {
        return childrenByParent[_addr];
    }
    
    // 7. Child Detail Query by ID
    function getChildDetails(bytes32 _childId) public view returns (ChildData memory) {
        require(childRegistry[_childId].birthTime > 0, "Child ID not found.");
        return childRegistry[_childId];
    }

    // 8. Child List Query by Marriage ID
    function getChildrenByMarriageId(bytes32 _marriageId) public view returns (bytes32[] memory) {
        return childrenByMarriageId[_marriageId];
    }
}