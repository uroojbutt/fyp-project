const router = require("express").Router();
const { chat } = require("../controllers/chatController");
// import the same auth middleware your recommendation route uses

router.post("/", /* authMiddleware, studentOnly, */ chat);

module.exports = router;