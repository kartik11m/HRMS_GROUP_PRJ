import {Router} from 'express'
import {authMiddleware,authorizeRoles} from '../middleware/auth.middleware.js'
import {listItems,getItem,userHistory,purchaseItem,addItem,stock,queue,resolveOrder} from '../controller/redeem.controller.js'

const router=Router()
const admin=authorizeRoles('Admin')
router.use(authMiddleware)
router.get('/items',listItems)
router.get('/items/:id',getItem)
router.get('/user/:id',userHistory)
router.post('/purchase',purchaseItem)
router.post('/items',admin,addItem)
router.patch('/items/:id',admin,stock)
router.get('/orders',admin,queue)
router.patch('/orders/:id',admin,resolveOrder)
export default router
