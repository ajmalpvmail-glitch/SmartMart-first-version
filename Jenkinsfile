
pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
                echo 'GitHub source code checked out'
            }
        }

        stage('Validate Docker Compose') {
            steps {
                sh 'docker compose config --quiet'
            }
        }

        stage('Build Docker Images') {
            steps {
                sh 'docker compose build'
            }
        }

        stage('Deploy to EC2') {
            steps {
                sh 'docker compose up -d --no-build'
            }
        }
    }

    post {
        success {
            echo 'SmartMart CI/CD Pipeline Successful!'
        }

        failure {
            echo 'SmartMart CI/CD Pipeline Failed!'
        }
    }
}
