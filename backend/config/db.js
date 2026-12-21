import dotenv from "dotenv"
import mongoose from 'mongoose';

dotenv.config();


const connectDb = async() => {
    try{
        await mongoose.connect(process.env.MONGO_URI, {})
        console.log(`database connected successfully`)
    }
    catch(error){
        console.log(`error connecting database: ${error.message}`)
        process.exit(1);
    }
}

export default connectDb;