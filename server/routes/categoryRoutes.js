const express = require('express');
const {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { protect } = require('../middleware/auth');
const {
  createCategoryValidation,
  updateCategoryValidation,
  idParamValidation,
} = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.route('/')
  .get(getCategories)
  .post(createCategoryValidation, createCategory);

router.route('/:id')
  .put(updateCategoryValidation, updateCategory)
  .delete(idParamValidation, deleteCategory);

module.exports = router;
