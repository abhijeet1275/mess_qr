import { createContext, useContext, useState, useEffect, useRef } from 'react'

const OrderQueueContext = createContext()

export const OrderQueueProvider = ({ children }) => {
    const [orderQueue, setOrderQueue] = useState([])
    const queueTimers = useRef({})

    // Add order to queue with 2-minute timeout
    const addToQueue = (orderData) => {
        const orderId = `order-${Date.now()}-${Math.random()}`
        const newOrder = {
            id: orderId,
            name: orderData.name,
            roll: orderData.roll,
            items: orderData.items,
            timestamp: new Date(),
            timeRemaining: 120, // 2 minutes in seconds
        }

        setOrderQueue(prev => [newOrder, ...prev])

        // Set timer to remove order after 2 minutes
        const timer = setTimeout(() => {
            setOrderQueue(prev => prev.filter(order => order.id !== orderId))
            delete queueTimers.current[orderId]
        }, 120000) // 2 minutes

        queueTimers.current[orderId] = timer

        return orderId
    }

    // Update remaining time for orders
    useEffect(() => {
        const interval = setInterval(() => {
            setOrderQueue(prev =>
                prev.map(order => ({
                    ...order,
                    timeRemaining: Math.max(0, order.timeRemaining - 1)
                })).filter(order => order.timeRemaining > 0)
            )
        }, 1000)

        return () => clearInterval(interval)
    }, [])

    // Cleanup timers on unmount
    useEffect(() => {
        return () => {
            Object.values(queueTimers.current).forEach(timer => clearTimeout(timer))
        }
    }, [])

    const value = {
        orderQueue,
        addToQueue,
        setOrderQueue,
        clearQueue: () => setOrderQueue([]),
    }

    return (
        <OrderQueueContext.Provider value={value}>
            {children}
        </OrderQueueContext.Provider>
    )
}

export const useOrderQueue = () => {
    const context = useContext(OrderQueueContext)
    if (!context) {
        throw new Error('useOrderQueue must be used within OrderQueueProvider')
    }
    return context
}